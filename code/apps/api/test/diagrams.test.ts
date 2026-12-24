import { JsonPatch } from "effect"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import { makeTestApp } from "./support/harness.ts"

const { dispose, page } = makeTestApp()
afterAll(() => dispose())

const get = (path: string) => page(path)
const send = (method: string, path: string, body: unknown) => page(path, { method, body })
const ev = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

const doubled = {
  title: "Truth",
  nodes: [
    { id: "p", label: "p is true" },
    { id: "p", label: "not p is false" }
  ],
  edges: []
}

describe("the diagram calls", () => {
  let sessionId = ""
  beforeAll(async () => {
    const course = {
      eventId: ev(1),
      courseId: "logic",
      title: "Logic",
      skills: [{ id: "tables", name: "Truth tables", prerequisites: [] }]
    }
    expect((await send("POST", "/api/courses", course)).status).toBe(200)
    const started = await send("POST", "/api/sessions/start", { eventId: ev(2), courseId: "logic" })
    expect(started.status).toBe(200)
    sessionId = started.json.sessionId
  })

  it("take a diagram from the guide through check, fix, show, read, patch and a board action", async () => {
    const ranked = await get("/api/diagrams/guide?need=the%20order%20of%20messages%20between%20two%20servers")
    expect(ranked.status).toBe(200)
    expect(ranked.json.types.map((t: any) => t.type)).toContain("sequence")
    const taught = await get("/api/diagrams/guide?type=flowchart")
    expect(taught.json.detail).toMatchObject({
      type: "flowchart",
      example: { mermaid: expect.stringContaining("flowchart") }
    })
    expect((await get("/api/diagrams/guide?type=nope")).status).toBe(422)

    const source = { _tag: "Model", type: "flowchart", model: doubled }
    const broken = await send("POST", "/api/diagrams/check", { source })
    expect(broken.status).toBe(200)
    expect(broken.json).toMatchObject({ ok: false, type: "flowchart" })
    const duplicate = broken.json.problems.find((p: any) => p.code === "duplicate-id")
    expect(duplicate.fix.length).toBeGreaterThan(0)
    const fixed = JsonPatch.apply(duplicate.fix, doubled)
    const clean = await send("POST", "/api/diagrams/check", { source: { ...source, model: fixed } })
    expect(clean.json).toMatchObject({ ok: true, type: "flowchart" })

    const base = { sessionId, skillId: "tables" }
    const refused = await send("POST", "/api/courses/logic/diagrams", { ...base, eventId: ev(10), source })
    expect(refused.status).toBe(422)
    expect(refused.json).toMatchObject({ _tag: "DiagramRejected", problems: [expect.anything()] })

    const shown = await send("POST", "/api/courses/logic/diagrams", {
      ...base,
      eventId: ev(11),
      source: { ...source, model: fixed }
    })
    expect(shown.status).toBe(200)
    const diagramId = `dgm_${ev(11)}`
    expect(shown.json).toMatchObject({ diagramId, revision: 1, type: "flowchart", title: "Truth" })

    const read = await get(`/api/diagrams/${diagramId}`)
    expect(read.status).toBe(200)
    expect(read.json).toMatchObject({ diagramId, revision: 1, svg: null, body: { version: 3, type: "flowchart" } })
    const drawn = await get(`/api/diagrams/${diagramId}?format=svg`)
    expect(drawn.json.svg).toMatch(/^<svg/)

    const rename = [{ op: "replace", path: "/nodes/p/label", value: "p holds" }]
    const patched = await send("PATCH", `/api/diagrams/${diagramId}`, {
      eventId: ev(12),
      sessionId,
      expectedRevision: 1,
      patch: rename
    })
    expect(patched.status).toBe(200)
    expect(patched.json).toMatchObject({ diagramId, revision: 2, undo: [{ op: "replace", value: "p is true" }] })
    const stale = await send("PATCH", `/api/diagrams/${diagramId}`, {
      eventId: ev(13),
      sessionId,
      expectedRevision: 1,
      patch: rename
    })
    expect(stale.status).toBe(409)
    expect(stale.json).toMatchObject({ _tag: "StaleDiagramRevision", expected: 1, current: 2 })

    const action = { kind: "select", part: "nodes/p", picked: ["nodes/p"] }
    const recorded = await send("POST", `/api/diagrams/${diagramId}/actions`, {
      eventId: ev(14),
      sessionId,
      revision: 2,
      action
    })
    expect(recorded.status).toBe(200)
    expect(recorded.json).toEqual({ eventId: ev(14), diagramId, revision: 2, picked: ["nodes/p"] })
    const nowhere = await send("POST", `/api/diagrams/${diagramId}/actions`, {
      eventId: ev(15),
      sessionId,
      revision: 2,
      action: { ...action, picked: ["nodes/zz"] }
    })
    expect(nowhere.status).toBe(422)

    const listed = await get("/api/courses/logic/diagrams")
    expect(listed.json.diagrams).toMatchObject([{ diagramId, revision: 2, type: "flowchart", title: "Truth" }])
    expect((await get("/api/courses/logic/diagrams?skillId=proofs")).json).toEqual({ diagrams: [] })
    expect((await get("/api/diagrams/dgm_none")).status).toBe(404)
  })

  it("refuse other sites, visitors who aren't signed in, and bodies that aren't JSON", async () => {
    const show = {
      eventId: ev(20),
      sessionId,
      skillId: "tables",
      source: { _tag: "Mermaid", text: "flowchart LR\n  a --> b" }
    }
    const elsewhere = { origin: "https://evil.test", "sec-fetch-site": "cross-site" }
    const diagrams = "/api/courses/logic/diagrams"
    expect(await page(diagrams, { method: "POST", body: show, headers: elsewhere })).toMatchObject({
      status: 403,
      json: { _tag: "CrossOrigin" }
    })
    expect(await page(diagrams, { method: "POST", body: show, user: null })).toMatchObject({
      status: 401,
      json: { _tag: "SignedOut" }
    })
    expect((await page("/api/diagrams/guide", { user: null })).status).toBe(401)
    expect((await send("POST", "/api/diagrams/check", "{not json")).status).toBe(422)
    expect((await send("POST", "/api/courses/logic/diagrams", { ...show, eventId: "nope" })).status).toBe(422)
    expect((await send("POST", "/api/courses/geometry/diagrams", show)).status).toBe(404)
  })
})
