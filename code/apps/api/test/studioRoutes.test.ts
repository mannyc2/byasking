import { afterEach, describe, expect, it } from "vitest"
import { MENO_COURSE, seedMeno } from "@tutor/course/seeds/meno"
import { CourseId, SkillId } from "@tutor/domain"
import { learnerPorts } from "@tutor/learner-store"
import { MAX_UPLOAD_BYTES } from "../src/workflows/corpusIngestWorkflow.ts"
import { makeTestApp, ORIGIN } from "./support/harness.ts"

const MENO = MENO_COURSE.courseId
const eventId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`
type Who = "ada" | "bob" | "nobody"

const open: Array<ReturnType<typeof makeTestApp>> = []
afterEach(async () => {
  await Promise.all(open.splice(0).map((app) => app.dispose()))
})

/** The whole app, Ada with a course of her own called "logic", and the Meno shared by her. */
const start = async () => {
  const app = makeTestApp()
  open.push(app)
  const ada = await app.learnerFor("ada")
  const { store } = learnerPorts(app.objectOf(ada.learnerId), {
    learnerId: ada.learnerId,
    tokenId: "web:test" as never,
    client: "web",
    agent: "web",
    scopes: ["tutor:manage"],
    jurisdiction: "g"
  })
  await app.runtime.runPromise(
    store.createCourse({
      eventId: eventId(900) as never,
      courseId: CourseId.make("logic"),
      title: "Logic",
      skills: [{ id: SkillId.make("tables"), name: "Truth tables", prerequisites: [] }]
    })
  )
  await app.runtime.runPromise(seedMeno(ada.learnerId))

  const send = (who: Who, path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    if (who !== "nobody") headers.set("cookie", `test_session=${who}`)
    if (init.method !== undefined && !headers.has("origin")) headers.set("origin", ORIGIN)
    return app.call(path, { ...init, headers })
  }
  const read = async (who: Who, path: string) => {
    const response = await send(who, path)
    return { status: response.status, body: (await response.json()) as any }
  }
  const post = async (who: Who, path: string, body: unknown) => {
    const response = await send(who, path, { method: "POST", body: JSON.stringify(body) })
    return { status: response.status, body: (await response.json()) as any }
  }
  const upload = async (who: Who, query: Record<string, string>, body: BodyInit) => {
    const path = `/api/courses/logic/sources/upload?${new URLSearchParams(query)}`
    const response = await send(who, path, { method: "POST", body, headers: { "content-type": "text/plain" } })
    return { status: response.status, body: (await response.json()) as any }
  }
  return { app, post, read, send, upload }
}

describe("POST /api/courses/:courseId/skills", () => {
  it("edits the learner's own map, and refuses an edit to a map that has moved on", async () => {
    const { post } = await start()
    const rename = { _tag: "RenameSkill", skillId: "tables", name: "Tables of truth" }
    const edited = await post("ada", "/api/courses/logic/skills", {
      eventId: eventId(1),
      expectedVersion: 1,
      edit: rename
    })
    expect(edited).toEqual({
      status: 200,
      body: { courseId: "logic", version: 2, skills: [{ id: "tables", name: "Tables of truth", prerequisites: [] }] }
    })

    const add = { _tag: "AddSkill", skillId: "proofs", name: "Proofs", prerequisites: ["tables"], after: "tables" }
    const stale = await post("ada", "/api/courses/logic/skills", { eventId: eventId(2), expectedVersion: 1, edit: add })
    expect(stale).toMatchObject({ status: 409, body: { _tag: "VersionConflict" } })
    expect(stale.body.message).toEqual(expect.any(String))

    // Bob has no course called that, and a body that isn't an edit names what is wrong with it.
    const theirs = await post("bob", "/api/courses/logic/skills", {
      eventId: eventId(3),
      expectedVersion: 2,
      edit: add
    })
    expect(theirs).toMatchObject({ status: 404, body: { _tag: "UnknownCourse" } })
    const garbled = await post("ada", "/api/courses/logic/skills", { eventId: eventId(4), expectedVersion: 2 })
    expect(garbled.status).toBe(422)
  })
})

describe("POST /api/courses/:courseId/sources", () => {
  it("adds a text to the owner's course once, and to nobody else's", async () => {
    const { post, read } = await start()
    const notes = { title: "Notes", licence: "Mine", referenceScheme: "heading", text: "# One\n\nA first thought." }
    const added = await post("ada", "/api/courses/logic/sources", notes)
    expect(added).toMatchObject({ status: 200, body: { reused: false, source: { title: "Notes" } } })
    const again = await post("ada", "/api/courses/logic/sources", notes)
    expect(again).toMatchObject({ status: 200, body: { reused: true, source: added.body.source } })
    expect((await read("ada", "/api/courses/logic/sources")).body.sources).toMatchObject([{ title: "Notes" }])

    const stranger = await post("bob", `/api/courses/${MENO}/sources`, notes)
    expect(stranger).toMatchObject({ status: 403, body: { _tag: "NotCourseOwner" } })
  })
})

describe("GET /api/courses/:courseId/beats", () => {
  it("lists the beats saved with a course", async () => {
    const { read } = await start()
    const { body, status } = await read("ada", `/api/courses/${MENO}/beats`)
    expect(status).toBe(200)
    expect(body.beats).toMatchObject([{ pinned: true, refs: ["Meno 80d", "Meno 80e"] }])
    expect(await read("ada", "/api/courses/logic/beats")).toEqual({ status: 200, body: { beats: [] } })
  })
})

describe("POST /api/courses/:courseId/beats/check", () => {
  it("passes what the text bears out, and names each thing it doesn't", async () => {
    const { post } = await start()
    const path = `/api/courses/${MENO}/beats/check`
    const quoted = "He admits it: “And now I know not what virtue is” [[Meno 80d]]."
    expect(await post("bob", path, { text: quoted })).toEqual({ status: 200, body: { refs: ["Meno 80d"] } })

    const made = "All learning is remembering what the soul forgot at birth"
    const { body, status } = await post("bob", path, { text: `Socrates: “${made}” [[Meno 81d]] and [[Meno 99a]]` })
    expect(status).toBe(422)
    expect(body.problems).toMatchObject([
      { kind: "unknown-passage", written: "[[Meno 99a]]" },
      { kind: "misquoted", written: made }
    ])
    for (const { message } of body.problems) expect(message).toEqual(expect.any(String))

    // A course that isn't there, and a beat that says nothing at all.
    expect((await post("bob", "/api/courses/nothing/beats/check", { text: quoted })).status).toBe(404)
    expect((await post("bob", path, { text: "" })).status).toBe(422)
  })
})

describe("POST /api/courses/:courseId/sources/upload", () => {
  const details = { title: "Notes", licence: "Mine", referenceScheme: "heading" }

  it("keeps the text and starts its ingest", async () => {
    const { app, upload } = await start()
    const text = "# One\n\nA first thought, too long to paste."
    const { body, status } = await upload("ada", { ...details, translator: "Ada" }, text)
    expect(status).toBe(202)
    expect(body.instanceId).toMatch(/^ingest-[0-9a-f]{32}$/)
    expect(body.uploadKey).toMatch(/^uploads\/logic-[0-9a-f]{12}\/[0-9a-f]{32}\.txt$/)
    expect(new TextDecoder().decode(app.seen.uploads.get(body.uploadKey))).toBe(text)
    const ada = await app.learnerFor("ada")
    expect(app.seen.ingests).toEqual([
      {
        instanceId: body.instanceId,
        params: {
          courseId: body.uploadKey.split("/")[1],
          owner: ada.learnerId,
          title: "Notes",
          edition: "",
          translator: "Ada",
          licence: "Mine",
          referenceScheme: "heading",
          uploadKey: body.uploadKey,
          originalKey: null
        }
      }
    ])
  })

  it("reads nothing of a course that isn't the caller's, or of an upload it can't take", async () => {
    const { app, send, upload } = await start()
    expect((await upload("bob", details, "# Theirs")).status).toBe(404)
    expect((await upload("ada", { licence: "Mine", referenceScheme: "heading" }, "# No title")).status).toBe(422)
    expect(await upload("ada", details, "")).toMatchObject({ status: 422, body: { _tag: "TextRejected" } })
    const latin1 = new Uint8Array([0x23, 0x20, 0xe9, 0x74, 0xe9])
    expect(await upload("ada", details, latin1)).toMatchObject({ status: 422, body: { _tag: "TextRejected" } })
    const huge = new Uint8Array(MAX_UPLOAD_BYTES + 1).fill(0x61)
    expect(await upload("ada", details, huge)).toMatchObject({ status: 413, body: { error: "too_large" } })

    // Signed out, and from another site.
    const path = `/api/courses/logic/sources/upload?${new URLSearchParams(details)}`
    expect((await send("nobody", path, { method: "POST", body: "# One" })).status).toBe(401)
    expect(
      (await send("ada", path, { method: "POST", body: "# One", headers: { origin: "https://evil.test" } })).status
    ).toBe(403)
    expect(app.seen.uploads.size).toBe(0)
    expect(app.seen.ingests).toEqual([])
  })
})

describe("the catalogue's calls under /api/courses", () => {
  it("shares a course and counts its learners, as /api/catalogue does", async () => {
    const { post, read } = await start()
    const shared = await post("ada", "/api/courses/logic/publish", { visibility: "link", rightsConfirmed: false })
    expect(shared).toMatchObject({ status: 200, body: { title: "Logic", visibility: "link", mine: true } })
    const counts = await read("ada", `/api/courses/${MENO}/counts`)
    expect(counts).toEqual(await read("ada", `/api/catalogue/${MENO}/counts`))
    expect(Object.keys(counts.body).toSorted()).toEqual(["activeThisWeek", "enrolled", "finished"])
    expect((await read("bob", `/api/courses/${MENO}/counts`)).status).toBe(403)
  })
})
