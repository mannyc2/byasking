import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { LearnerId } from "@tutor/domain"
import { makeStack, ORIGIN, type Stack } from "../src/harness.ts"
import { agentOf, ev } from "./support/agent.ts"

const MENO = {
  courseId: "meno",
  title: "Meno",
  skills: [{ id: "paradox", name: "Meno's paradox", prerequisites: [] }]
}

const ARGUMENT = {
  _tag: "ArgumentMap",
  label: "Meno's argument",
  layout: "converging",
  premises: [
    { id: "p1", text: "If you know it, you need not look for it", madeBy: "source" },
    { id: "p2", text: "If you don't know it, you can't look for it", madeBy: "source" }
  ],
  conclusion: { id: "c", text: "So inquiry is pointless", madeBy: "source" }
}

/** A flowchart with one id twice, the mistake the check finds and sends a fix for. */
const DOUBLED = {
  title: "Inquiry",
  nodes: [
    { id: "q", label: "Ask what virtue is" },
    { id: "q", label: "Recollect" }
  ],
  edges: []
}

/** RFC 6902 on plain JSON with index paths, as a client applies a fix the check sent. */
const applyFix = (doc: any, ops: ReadonlyArray<{ op: string; path: string; value?: unknown }>) => {
  const copy = structuredClone(doc)
  for (const { op, path, value } of ops) {
    const keys = path.split("/").slice(1)
    const last = keys.pop()!
    const parent = keys.reduce((at, key) => at[key], copy)
    if (op !== "remove") parent[last] = value
    else if (Array.isArray(parent)) parent.splice(Number(last), 1)
    else delete parent[last]
  }
  return copy
}

/**
 * M2: the agent teaches on the learner's stage over MCP (a beat, then a diagram it learns to draw, checks, fixes, shows
 * and patches), the learner's open page hears every change live, the learner answers and acts on the board over HTTP,
 * and the agent reads the answer and records the check, against the one learner object behind both.
 */
describe("M2: the stage and its diagrams, between an agent and the learner's page", () => {
  let stack: Stack
  let agent: ReturnType<typeof agentOf>
  let token = ""
  let learnerId = "" as LearnerId
  let sessionId = ""
  beforeAll(async () => {
    stack = await makeStack()
    agent = agentOf(stack)
    learnerId = (await stack.learnerFor("ada")).learnerId
    token = (await agent.connect("ada")).access_token
    await agent.ok(token, "create_course", { eventId: ev(1), ...MENO })
    sessionId = (await agent.ok(token, "start_session", { eventId: ev(2), courseId: "meno" })).sessionId
  })
  afterAll(() => stack.dispose())
  const heard = () => stack.objects.host(learnerId).heard

  it("puts a beat on the stage, and the learner's page hears it and answers it", async () => {
    const shown = await agent.ok(token, "show_beat", {
      eventId: ev(10),
      sessionId,
      skillId: "paradox",
      title: "Two horns",
      scene: ARGUMENT,
      captions: [{ text: "Meno gives two cases." }],
      ask: { _tag: "Stage", says: { text: "Which premise would you give up?" } }
    })
    const { beatId } = shown
    expect(shown).toMatchObject({ seq: 1, url: `${ORIGIN}/session/meno` })
    expect(heard()).toContainEqual({ _tag: "DiagramChanged", diagramId: beatId, courseId: "meno", revision: 1 })

    const stage = await stack.page("ada", "/api/sessions/meno/stage")
    expect(stage.json).toMatchObject({ sessionId, beats: [{ beatId, seq: 1, scene: { _tag: "ArgumentMap" } }] })
    const answered = await stack.page("ada", "/api/sessions/meno/answers", {
      method: "POST",
      body: { eventId: ev(11), sessionId, beatId, pickedNodeId: "p2", text: "You can half know it", confidence: "high" }
    })
    expect(answered.status, JSON.stringify(answered.json)).toBe(200)

    const read = await agent.ok(token, "read_answer", { sessionId })
    expect(read).toMatchObject({ answered: true, answer: { text: "You can half know it", pickedNodeId: "p2" } })
  })

  it("learns a diagram type, checks it, fixes it from the check, shows and patches it, all live", async () => {
    const guide = await agent.ok(token, "guide_diagram", { need: "the steps of an inquiry" })
    expect(guide.types.map((t: any) => t.type)).toContain("flowchart")
    expect((await agent.ok(token, "guide_diagram", { type: "flowchart" })).detail).toMatchObject({ type: "flowchart" })

    const source = { _tag: "Model", type: "flowchart", model: DOUBLED }
    const report = await agent.ok(token, "check_diagram", { source })
    expect(report).toMatchObject({ ok: false, type: "flowchart" })
    const duplicate = report.problems.find((p: any) => p.code === "duplicate-id")
    const fixed = { ...source, model: applyFix(DOUBLED, duplicate.fix) }
    expect(await agent.ok(token, "check_diagram", { source: fixed })).toMatchObject({ ok: true })

    // An agent that skips the check is refused at show time, with the same fix in words.
    const refused = await agent.tool(token, "show_diagram", {
      eventId: ev(20),
      sessionId,
      courseId: "meno",
      skillId: "paradox",
      source
    })
    expect(refused.isError).toBe(true)
    const shown = await agent.ok(token, "show_diagram", {
      eventId: ev(21),
      sessionId,
      courseId: "meno",
      skillId: "paradox",
      source: fixed
    })
    const diagramId = `dgm_${ev(21)}`
    expect(shown).toMatchObject({ diagramId, revision: 1, type: "flowchart" })
    expect(heard().at(-1)).toEqual({ _tag: "DiagramChanged", diagramId, courseId: "meno", revision: 1 })

    const patched = await agent.ok(token, "patch_diagram", {
      eventId: ev(22),
      sessionId,
      diagramId,
      expectedRevision: 1,
      patch: [{ op: "replace", path: "/nodes/q/label", value: "Ask what virtue is, again" }]
    })
    expect(patched).toMatchObject({ diagramId, revision: 2 })
    expect(heard().at(-1)).toEqual({ _tag: "DiagramChanged", diagramId, courseId: "meno", revision: 2 })
    // A patch against a revision that has moved on is refused, not merged.
    const stale = await agent.tool(token, "patch_diagram", {
      eventId: ev(23),
      sessionId,
      diagramId,
      expectedRevision: 1,
      patch: [{ op: "replace", path: "/nodes/q/label", value: "Lost" }]
    })
    expect(stale.isError).toBe(true)

    // The learner acts on the board from their page; the agent sees it on the diagram.
    const acted = await stack.page("ada", `/api/diagrams/${diagramId}/actions`, {
      method: "POST",
      body: {
        eventId: ev(24),
        sessionId,
        revision: 2,
        action: { kind: "select", part: "nodes/q", picked: ["nodes/q"] }
      }
    })
    expect(acted.status, JSON.stringify(acted.json)).toBe(200)
    expect(acted.json).toEqual({ eventId: ev(24), diagramId, revision: 2, picked: ["nodes/q"] })
    expect(await agent.ok(token, "get_diagram", { diagramId })).toMatchObject({ diagramId, revision: 2 })

    // The picture itself: SVG the page can show, under a policy that runs nothing.
    const drawn = await stack.call(`/api/diagrams/${diagramId}?format=svg`, {
      headers: { cookie: "test_session=ada", origin: ORIGIN, "sec-fetch-site": "same-origin" }
    })
    expect(drawn.status).toBe(200)
    expect(drawn.headers.get("content-type")).toContain("image/svg+xml")
    const policy = drawn.headers.get("content-security-policy") ?? ""
    expect(policy).toContain("default-src 'none'")
    expect(policy).not.toMatch(/script-src/)
    const svg = await drawn.text()
    expect(svg).toMatch(/^<svg/)
    expect(svg).not.toMatch(/<script/i)
    expect(svg).toContain("Ask what virtue is, again")
  })

  it("records the check from what the learner answered, once", async () => {
    const check = {
      eventId: ev(30),
      sessionId,
      skillId: "paradox",
      kind: "practice",
      outcome: "partial",
      prompted: false,
      hintCount: 0,
      targetLevel: 1,
      confidence: "high"
    }
    const recorded = await agent.ok(token, "record_check", check)
    expect(await agent.ok(token, "record_check", check)).toEqual(recorded)
    const history = await agent.ok(token, "get_skill_history", { courseId: "meno", skillId: "paradox" })
    expect(history.checks.map((c: any) => c.checkId)).toEqual([ev(30)])

    // Another learner sees none of it.
    const other = await stack.page("bob", "/api/sessions/meno/stage")
    expect(other.json).toMatchObject({ sessionId: null, beats: [] })
    expect((await stack.page("bob", `/api/diagrams/dgm_${ev(21)}`)).status).toBe(404)
  })
})
