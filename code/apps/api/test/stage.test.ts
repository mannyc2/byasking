import { runInNewContext } from "node:vm"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { STAGE_APP_URI } from "@tutor/core/capabilities/stage"
import { APP_MIME_TYPE, embeddedJson, sessionApp } from "../src/mcp/app.ts"
import { agentOf, COURSE, ev } from "./support/agent.ts"
import { makeTestApp, ORIGIN } from "./support/harness.ts"
import { twoPremises } from "../../../packages/domain/test/fixtures.ts"

const throughJson = (value: unknown) => JSON.parse(JSON.stringify(value))

const beat = (sessionId: string, n: number, over: Record<string, unknown> = {}) => ({
  eventId: ev(n),
  sessionId,
  skillId: "truth-tables",
  ...twoPremises,
  ...over
})

describe("a lesson across an agent and the learner's page", () => {
  const app = makeTestApp()
  const agent = agentOf(app)
  const { page } = app
  let token: string
  let sessionId: string
  let heard: { readonly ada: Array<any>; readonly bob: Array<any> }
  beforeAll(async () => {
    const mine = await agent.personalToken("ada")
    token = mine.token
    heard = { ada: app.heardBy(mine.learnerId), bob: app.heardBy((await app.learnerFor("bob")).learnerId) }
    await agent.tool(token, "create_course", { eventId: ev(1), ...COURSE })
    sessionId = (await agent.tool(token, "start_session", { eventId: ev(2), courseId: "logic" })).structuredContent
      .sessionId
  })
  afterAll(() => app.dispose())
  const STAGE = "/api/courses/logic/stage"
  const inSession = (path: string) => `/api/sessions/${sessionId}/${path}`

  it("goes from show_beat to the stage, the learner's answer, and read_answer", async () => {
    expect((await page(STAGE)).json).toEqual({
      courseId: "logic",
      sessionId,
      beats: [],
      ownNodes: [],
      pendingAnswer: null,
      steer: null
    })

    const shown = await agent.tool(token, "show_beat", beat(sessionId, 10))
    const { beatId } = shown.structuredContent
    expect(shown.structuredContent).toMatchObject({ seq: 1, url: `${ORIGIN}/session/logic` })
    expect(heard.ada).toContainEqual({ _tag: "DiagramChanged", diagramId: beatId, courseId: "logic", revision: 1 })

    const stage = await page(STAGE)
    expect(stage.headers.get("cache-control")).toBe("no-store")
    expect(stage.json.beats).toMatchObject([{ beatId, seq: 1, scene: { _tag: "ArgumentMap" } }])

    const sent = await page(inSession("answers"), {
      method: "POST",
      body: { eventId: ev(11), beatId, pickedNodeId: "p2", text: "You can half know it", confidence: "high" }
    })
    expect(sent.status).toBe(200)
    expect(sent.json).toMatchObject({ answer: { pickedNodeId: "p2" }, ownNode: { under: "p2" } })
    const steered = await page(inSession("steer"), { method: "POST", body: { signal: "harder" } })
    expect(steered.json).toMatchObject({ sessionId, beatId, signal: "harder" })

    const read = await agent.tool(token, "read_answer", { sessionId })
    expect(read.structuredContent).toMatchObject({
      answered: true,
      answer: { text: "You can half know it", confidence: "high" },
      steer: { signal: "harder" }
    })
    expect(read.content[0].text).toContain(`wrote "You can half know it"`)
    expect((await page(inSession("answers/latest"))).json).toMatchObject({ answered: true, beatId })
    expect((await page(inSession("beats"))).json.beats).toMatchObject([{ beatId }])
    expect((await page(STAGE)).json).toMatchObject({
      pendingAnswer: { pickedNodeId: "p2" },
      steer: { signal: "harder" },
      ownNodes: [{ nodeId: sent.json.ownNode.nodeId }]
    })
  })

  it("marks the beat over HTTP as update_stage does over MCP", async () => {
    const beatId = `beat_${ev(10)}`
    const patched = await page(inSession(`beats/${beatId}`), {
      method: "PATCH",
      body: { eventId: ev(20), signals: [{ part: "p2", signal: { state: "conflict" } }] }
    })
    expect(patched.status).toBe(200)
    expect(patched.json.beat).toMatchObject({ revision: 2, marks: [{ part: "p2", signal: { state: "conflict" } }] })
    const updated = await agent.tool(token, "update_stage", { eventId: ev(21), sessionId, beatId, focus: "c" })
    expect(updated.structuredContent.beat).toMatchObject({ revision: 3, focus: "c" })
    expect(heard.ada.at(-1)).toMatchObject({ diagramId: beatId, revision: 3 })
    const nowhere = await page(inSession(`beats/${beatId}`), {
      method: "PATCH",
      body: { eventId: ev(22), focus: "z" }
    })
    expect(nowhere).toMatchObject({ status: 404, json: { _tag: "UnknownNode" } })
  })

  it("takes back one of the learner's own nodes, and nothing else", async () => {
    const own = `own_${ev(11)}`
    const remove = (id: string) => page(inSession(`own-nodes/${id}`), { method: "DELETE" })
    expect(await remove("p1")).toMatchObject({ status: 404, json: { _tag: "UnknownNode" } })
    expect(await remove(own)).toMatchObject({ status: 200, json: { nodeId: own } })
    expect(await remove(own)).toMatchObject({ status: 404 })
    expect((await page(STAGE)).json.ownNodes).toEqual([])
  })

  it("keeps each learner's stage from the others", async () => {
    expect((await page(STAGE, { user: "bob" })).json).toMatchObject({ sessionId: null, beats: [] })
    const answer = { eventId: ev(30), beatId: `beat_${ev(10)}`, text: "Mine now" }
    expect(await page(inSession("answers"), { method: "POST", body: answer, user: "bob" })).toMatchObject({
      status: 409,
      json: { _tag: "SessionClosed" }
    })
    const { token: bobs } = await agent.personalToken("bob")
    expect((await agent.tool(bobs, "read_answer", { sessionId })).isError).toBe(true)
    expect(heard.bob).toEqual([])
  })

  it.each([
    ["no one signed in", { cookie: "" }, 401, "SignedOut"],
    ["another site", { origin: "https://evil.example", "sec-fetch-site": "cross-site" }, 403, "CrossOrigin"],
    ["a sibling subdomain", { origin: "https://x.tutor.test", "sec-fetch-site": "same-site" }, 403, "CrossOrigin"]
  ])("refuses a call from %s", async (_, headers: Record<string, string>, status, _tag) => {
    const beatId = `beat_${ev(10)}`
    const answer = { eventId: ev(40), beatId, text: "Hi" }
    const calls = [
      page(inSession("answers"), { method: "POST", body: answer, headers }),
      page(inSession("steer"), { method: "POST", body: { signal: "easier" }, headers }),
      page(inSession(`own-nodes/own_${ev(11)}`), { method: "DELETE", headers }),
      page(inSession(`beats/${beatId}`), { method: "PATCH", body: { eventId: ev(41), focus: "c" }, headers }),
      page(STAGE, { headers })
    ]
    for (const refused of await Promise.all(calls)) expect(refused).toMatchObject({ status, json: { _tag } })
    expect((await page(STAGE)).json.steer.signal).toBe("harder")
  })

  it.each([
    ["HTML in an answer", "answers", { text: "<img src=x onerror=alert(1)>" }, 422, "TextRejected"],
    ["a link in an answer", "answers", { text: "see https://evil.example/x" }, 422, "TextRejected"],
    ["an empty answer", "answers", {}, 422, "BeatRejected"],
    ["a part that isn't there", "answers", { pickedNodeId: "z" }, 404, "UnknownNode"],
    ["a way to steer there isn't", "steer", { signal: "louder" }, 422, "TextRejected"],
    ["a body that isn't JSON", "answers", "{", 422, "TextRejected"]
  ])("refuses %s, and says what is wrong", async (_, path, content, status, _tag) => {
    const body = typeof content === "string" ? content : { eventId: ev(50), beatId: `beat_${ev(10)}`, ...content }
    const refused = await page(inSession(path), { method: "POST", body })
    expect(refused).toMatchObject({ status, json: { _tag } })
  })

  it("refuses a beat with HTML in it, whoever sends it", async () => {
    const before = (await page(STAGE)).json.beats.length
    for (const over of [
      { captions: [{ text: "Hi <script>alert(1)</script>" }] },
      { title: "<b>Bold</b>" },
      { scene: { _tag: "Html", html: "<b>hi</b>" } }
    ]) {
      const { json } = await agent.rpc(token, "tools/call", { name: "show_beat", arguments: beat(sessionId, 60, over) })
      expect(json.error !== undefined || json.result.isError === true).toBe(true)
    }
    expect((await page(STAGE)).json.beats.length).toBe(before)
  })

  it("has nothing below the answers path", async () => {
    expect((await page(inSession("answers/more"), { method: "POST", body: {} })).status).toBe(404)
  })

  it("answers the learner's own device by its token as it does their page", async () => {
    const seen = await app.device(token, STAGE)
    expect(seen).toMatchObject({ status: 200, json: (await page(STAGE)).json })
    const beatId = `beat_${ev(10)}`
    const sent = await app.device(token, inSession("answers"), {
      method: "POST",
      body: { eventId: ev(70), beatId, text: "From my phone" }
    })
    expect(sent).toMatchObject({ status: 200, json: { answer: { text: "From my phone" } } })
  })

  it("serves the app show_beat names, the same for everyone", async () => {
    const listed = await agent.rpc(token, "tools/list")
    const tool = listed.json.result.tools.find(({ name }: { name: string }) => name === "show_beat")
    expect(tool._meta.ui.resourceUri).toBe(STAGE_APP_URI)
    const { json } = await agent.rpc(token, "resources/read", { uri: STAGE_APP_URI }, { "mcp-name": STAGE_APP_URI })
    const [content] = json.result.contents
    expect(content).toMatchObject({
      uri: STAGE_APP_URI,
      mimeType: APP_MIME_TYPE,
      _meta: { ui: { csp: { connectDomains: [], resourceDomains: [] } } }
    })
    expect(content.text).toBe(sessionApp(ORIGIN))
  })
})

describe("the app's card", () => {
  const html = sessionApp(ORIGIN)
  const script = /<script>([\s\S]*)<\/script>/.exec(html)![1]!
  const setup = /id="setup">([^<]*)</.exec(html)![1]!

  /** Runs the card's own script over just enough of a page, with a host that answers it. */
  const open = (hostCapabilities: Record<string, unknown> = {}) => {
    const element = (text = "") => ({ textContent: text, hidden: false, href: "", on: {} as Record<string, any> })
    const elements: Record<string, ReturnType<typeof element>> = {
      setup: element(setup),
      title: element("On the stage"),
      captions: element(),
      question: element(),
      open: element()
    }
    const withEvents = Object.fromEntries(
      Object.entries(elements).map(([id, el]) => [
        id,
        Object.assign(el, { addEventListener: (name: string, run: unknown) => void (el.on[name] = run) })
      ])
    )
    const sent: Array<any> = []
    const parent = { postMessage: (message: unknown) => void sent.push(throughJson(message)) }
    let listen: (event: unknown) => void = () => {}
    runInNewContext(script, {
      document: { getElementById: (id: string) => withEvents[id], documentElement: { offsetHeight: 120 } },
      parent,
      URL,
      addEventListener: (_: string, run: typeof listen) => void (listen = run)
    })
    const tell = (data: unknown, source: unknown = parent) => listen({ data, source })
    tell({ jsonrpc: "2.0", id: 1, result: { hostCapabilities } })
    const result = (structuredContent: unknown, source?: unknown) =>
      tell({ jsonrpc: "2.0", method: "ui/notifications/tool-result", params: { structuredContent } }, source)
    const click = () => {
      const event = { prevented: false, preventDefault: () => void (event.prevented = true) }
      elements["open"]!.on["click"](event)
      return event.prevented
    }
    return { click, elements, result, sent }
  }
  const shown = {
    title: "Two premises",
    captions: ["Meno gives two cases.", "Both end badly."],
    question: "Which would you give up?",
    url: `${ORIGIN}/session/logic`
  }

  it("says hello to the host, then shows the beat and where to answer it", () => {
    const { elements, result, sent } = open()
    expect(sent.map(({ method }) => method)).toEqual([
      "ui/initialize",
      "ui/notifications/initialized",
      "ui/notifications/size-changed"
    ])
    result(shown)
    expect(elements["title"]!.textContent).toBe("Two premises")
    expect(elements["captions"]!.textContent).toBe("Meno gives two cases. Both end badly.")
    expect(elements["question"]).toMatchObject({ textContent: "Which would you give up?", hidden: false })
    expect(elements["open"]!.href).toBe(`${ORIGIN}/session/logic`)
    result({ ...shown, question: null })
    expect(elements["question"]!.hidden).toBe(true)
  })

  it("opens the page through a host that can, and by itself otherwise", () => {
    const plain = open()
    plain.result(shown)
    expect(plain.click()).toBe(false)
    const hosted = open({ openLinks: {} })
    hosted.result(shown)
    expect(hosted.click()).toBe(true)
    expect(hosted.sent.at(-1)).toMatchObject({ method: "ui/open-link", params: { url: `${ORIGIN}/session/logic` } })
  })

  it("links nowhere but our own site, and listens to nobody but the host", () => {
    const { elements, result } = open()
    for (const url of ["javascript:alert(1)", "https://evil.example/session/logic", "not a url", 7]) {
      result({ ...shown, url })
      expect(elements["open"]!.href).toBe(ORIGIN)
    }
    result({ ...shown, title: "From elsewhere" }, {})
    expect(elements["title"]!.textContent).toBe("Two premises")
  })

  it("never turns what it's given into markup", () => {
    for (const unsafe of ["innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval("]) {
      expect(html).not.toContain(unsafe)
    }
    expect(html).toContain("default-src 'none'")
    const tricky = `</script><script>alert("&")</script><!--`
    expect(embeddedJson(tricky)).not.toMatch(/[<>&]/)
    expect(JSON.parse(embeddedJson(tricky))).toBe(tricky)
  })
})
