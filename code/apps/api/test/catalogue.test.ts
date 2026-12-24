import { afterEach, describe, expect, it } from "vitest"
import { Effect, Schema } from "effect"
import { CourseDetails } from "@tutor/core/capabilities/coursePages"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { MENO_COURSE, seedMeno } from "../../../packages/course/test/meno.ts"
import { CourseId } from "@tutor/domain"
import { makeTestApp, signedInAs } from "./support/harness.ts"

const MENO = MENO_COURSE.courseId
const eventId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`
type Who = "ada" | "bob" | "nobody"

/** The whole app, whose catalogue a test fills as someone sharing a course would. */
const start = async () => {
  const app = makeTestApp()
  const owner = await app.learnerFor("ada")
  const send = (who: Who, path: string, init: Parameters<typeof app.page>[1] = {}) =>
    app.page(path, { ...init, user: who === "nobody" ? null : who })
  const read = async (who: Who, path: string) => {
    const { json, status } = await send(who, path)
    return { status, body: json }
  }
  const post = async (who: Who, path: string, body: unknown, headers: Record<string, string> = {}) => {
    const { json, status } = await send(who, path, { method: "POST", body, headers })
    return { status, body: json }
  }
  return { app, catalogue: app.runtime, dispose: app.dispose, owner, post, read, send }
}

let running: Awaited<ReturnType<typeof start>> | undefined
const started = async () => (running = await start())
afterEach(async () => {
  await running?.dispose()
  running = undefined
})

/** Ada's own course in her own store, as an agent makes one. */
const makeOwnCourse = ({ post }: Awaited<ReturnType<typeof start>>) =>
  post("ada", "/api/courses", {
    eventId: eventId(900),
    courseId: "logic",
    title: "Logic",
    skills: [{ id: "tables", name: "Truth tables", prerequisites: [] }]
  })

describe("GET /api/catalogue", () => {
  it("lists public courses for anyone, and finds them by words", async () => {
    const { catalogue, owner, read, send } = await started()
    expect((await read("nobody", "/api/catalogue")).body).toEqual({ courses: [], nextAfter: null })
    await catalogue.runPromise(seedMeno(owner.learnerId))
    const { body, status } = await read("nobody", "/api/catalogue?query=plato%20MENO")
    expect(status).toBe(200)
    const { courseId, description, title } = MENO_COURSE
    expect(body.courses).toEqual([{ courseId, title, description, version: 1, skills: 5, sources: 1 }])
    expect((await read("nobody", "/api/catalogue?query=aristotle")).body.courses).toEqual([])
    expect((await send("nobody", "/api/catalogue")).headers.get("cache-control")).toBe("no-store")
  })

  it("pages, and says what is wrong with an address it can't read", async () => {
    const { catalogue, owner, read } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    expect((await read("nobody", "/api/catalogue?limit=1")).body.courses).toHaveLength(1)
    expect((await read("nobody", `/api/catalogue?after=${MENO}`)).body.courses).toEqual([])
    const { body, status } = await read("nobody", "/api/catalogue?limit=many")
    expect(status).toBe(422)
    expect(body).toMatchObject({ _tag: "TextRejected", field: "limit" })
  })
})

describe("GET /api/catalogue/:courseId", () => {
  it("gives the course, its texts and its versions, and never whose it is", async () => {
    const { catalogue, owner, read } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    const { body, status } = await read("bob", `/api/catalogue/${MENO}`)
    expect(status).toBe(200)
    expect(Schema.is(Schema.toEncoded(CourseDetails))(body)).toBe(true)
    expect(body.course).toMatchObject({ courseId: MENO, version: 1, visibility: "public", mine: false })
    expect(body.course.skills).toHaveLength(5)
    expect(body.sources).toMatchObject([{ title: "Meno", translator: "Benjamin Jowett", status: "ready" }])
    expect(body.versions).toMatchObject([{ version: 1, summary: "The first version." }])
    expect(JSON.stringify(body)).not.toContain(owner.learnerId)
    expect((await read("ada", `/api/catalogue/${MENO}`)).body.course.mine).toBe(true)
  })

  it("is 404 for a course that isn't there, and the same for one that is private", async () => {
    const { catalogue, owner, read } = await started()
    const secret = { ...MENO_COURSE, courseId: CourseId.make("secret"), owner: owner.learnerId }
    await catalogue.runPromise(CourseStore.use((store) => store.createSharedCourse(secret)))
    expect((await read("ada", "/api/catalogue/secret")).status).toBe(200)
    for (const who of ["bob", "nobody"] as const) {
      const [hidden, missing] = [await read(who, "/api/catalogue/secret"), await read(who, "/api/catalogue/missing")]
      expect(hidden.status).toBe(404)
      expect(hidden.body).toMatchObject({ _tag: "UnknownCourse", courseId: "secret" })
      expect(JSON.stringify(hidden).replaceAll("secret", "missing")).toBe(JSON.stringify(missing))
    }
  })
})

describe("POST /api/catalogue/:courseId/copy", () => {
  it("starts the course for the learner, and counts one more without saying who", async () => {
    const { catalogue, owner, post, read } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    const copied = await post("bob", `/api/catalogue/${MENO}/copy`, { eventId: eventId(1) })
    expect(copied).toEqual({ status: 200, body: { courseId: MENO, title: "Plato's Meno", skills: 5, version: 1 } })
    const own = await read("bob", `/api/courses/${MENO}`)
    expect(own.status).toBe(200)
    expect(own.body.skills).toHaveLength(5)
    // Asking again finds the same course and counts nobody twice.
    const again = await post("bob", `/api/catalogue/${MENO}/copy`, { eventId: eventId(2) })
    expect(again.body).toMatchObject({ courseId: MENO, version: null })
    const counts = await read("ada", `/api/catalogue/${MENO}/counts`)
    expect(counts).toEqual({ status: 200, body: { enrolled: 1, activeThisWeek: 0, finished: 0 } })
  })
})

describe("/api/courses/:courseId/learners", () => {
  const learners = `/api/courses/${MENO}/learners`

  it("shows nobody until they ask, then only the name they gave, and stops when they say so", async () => {
    const { catalogue, owner, post, read } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    await post("bob", `/api/catalogue/${MENO}/copy`, { eventId: eventId(1) })
    const nobody = { visibility: "public", mine: false, shownAs: null, learners: [] }
    expect(await read("bob", learners)).toEqual({ status: 200, body: nobody })

    const shown = await post("bob", learners, { courseId: MENO, name: " Bo " })
    expect(shown.status).toBe(200)
    expect(shown.body).toMatchObject({ shownAs: "Bo", learners: [{ name: "Bo", learned: 0, me: true }] })
    const seen = await read("ada", learners)
    expect(seen.body).toMatchObject({ mine: true, shownAs: null, learners: [{ name: "Bo", learned: 0, me: false }] })
    expect(Object.keys(seen.body.learners[0]).sort()).toEqual(["learned", "me", "name", "skillId"])

    expect((await post("bob", learners, { courseId: MENO, name: null })).body).toEqual(nobody)
    expect((await read("ada", learners)).body.learners).toEqual([])
  })

  it("answers a course that was never shared with nobody, and hides one the reader can't open", async () => {
    const run = await started()
    await makeOwnCourse(run)
    const own = { visibility: "private", mine: true, shownAs: null, learners: [] }
    expect(await run.read("ada", "/api/courses/logic/learners")).toEqual({ status: 200, body: own })
    expect((await run.read("bob", "/api/courses/logic/learners")).status).toBe(404)
    expect((await run.read("nobody", "/api/courses/logic/learners")).status).toBe(401)
    // Someone who hasn't started a course isn't learning it.
    await run.catalogue.runPromise(seedMeno(run.owner.learnerId))
    expect((await run.post("bob", learners, { courseId: MENO, name: "Bo" })).status).toBe(404)
  })

  it("takes a learner off a course they delete", async () => {
    const { catalogue, owner, post, read } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    await post("bob", `/api/catalogue/${MENO}/copy`, { eventId: eventId(1) })
    await post("bob", learners, { courseId: MENO, name: "Bo" })
    const deleted = await post("bob", "/api/courses/delete", { eventId: eventId(2), courseId: MENO })
    expect(deleted.body).toEqual({ outcome: "deleted" })
    expect((await read("ada", learners)).body.learners).toEqual([])
  })
})

describe("who may write", () => {
  it("refuses a visitor, another site and a call that won't say where it's from, and changes nothing", async () => {
    const { app, catalogue, owner, post, read } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    const calls = {
      copy: { eventId: eventId(1) },
      publish: { visibility: "private", rightsConfirmed: false },
      report: { reason: "spam" }
    }
    for (const [name, body] of Object.entries(calls)) {
      const path = `/api/catalogue/${MENO}/${name}`
      expect((await post("nobody", path, body)).status, name).toBe(401)
      const forged = await post("ada", path, body, { origin: "https://evil.test", "sec-fetch-site": "cross-site" })
      expect(forged, name).toMatchObject({ status: 403, body: { _tag: "CrossOrigin" } })
      const unsaid = await app.ask(path, { method: "POST", body, headers: { cookie: signedInAs("ada") } })
      expect(unsaid.status, name).toBe(403)
    }
    expect((await read("nobody", `/api/catalogue/${MENO}/counts`)).status).toBe(401)
    expect((await read("nobody", `/api/catalogue/${MENO}`)).body.course.visibility).toBe("public")
    expect((await read("ada", `/api/catalogue/${MENO}/counts`)).body.enrolled).toBe(0)
  })

  it("is 422 for a body it can't read, naming the field", async () => {
    const { catalogue, owner, post } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    const path = `/api/catalogue/${MENO}/report`
    const wrong = await post("bob", path, { reason: "dull" })
    expect(wrong).toMatchObject({ status: 422, body: { _tag: "TextRejected", field: "reason" } })
    for (const garbled of ["{", []]) expect((await post("bob", path, garbled)).status).toBe(422)
  })
})

describe("POST /api/catalogue/:courseId/publish", () => {
  it("shares the owner's own course, and goes public only once they confirm the rights", async () => {
    const run = await started()
    const { post, read } = run
    await makeOwnCourse(run)
    const path = "/api/catalogue/logic/publish"
    const refused = await post("ada", path, { visibility: "public", rightsConfirmed: false })
    expect(refused).toMatchObject({ status: 422, body: { _tag: "RightsNotConfirmed" } })
    expect((await read("nobody", "/api/catalogue")).body.courses).toEqual([])

    const shared = await post("ada", path, { visibility: "public", rightsConfirmed: true, description: "And or not." })
    expect(shared).toMatchObject({
      status: 200,
      body: { title: "Logic", version: 1, visibility: "public", mine: true }
    })
    expect(shared.body.courseId).toMatch(/^logic-[0-9a-f]{12}$/)
    const { courses } = (await read("bob", "/api/catalogue")).body
    expect(courses).toMatchObject([{ courseId: shared.body.courseId, description: "And or not.", skills: 1 }])
    // Bob has no course by that name, and the shared one isn't his to change.
    expect((await post("bob", path, { visibility: "private", rightsConfirmed: false })).status).toBe(404)
    const theirs = `/api/catalogue/${shared.body.courseId}/publish`
    const stranger = await post("bob", theirs, { visibility: "private", rightsConfirmed: false })
    expect(stranger).toMatchObject({ status: 403, body: { _tag: "NotCourseOwner" } })
  })
})

describe("GET /api/catalogue/:courseId/counts", () => {
  it("gives the owner totals, and everyone else 403", async () => {
    const { catalogue, owner, read } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    const { body } = await read("ada", `/api/catalogue/${MENO}/counts`)
    expect(Object.keys(body).toSorted()).toEqual(["activeThisWeek", "enrolled", "finished"])
    const stranger = await read("bob", `/api/catalogue/${MENO}/counts`)
    expect(stranger).toMatchObject({ status: 403, body: { _tag: "NotCourseOwner" } })
  })
})

describe("POST /api/catalogue/:courseId/report", () => {
  it("stores the report unsigned", async () => {
    const { app, catalogue, owner, post } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    const sent = { reason: "inaccurate", details: "80d starts one line too late." }
    const reported = await post("bob", `/api/catalogue/${MENO}/report`, sent)
    expect(reported).toEqual({ status: 200, body: { outcome: "reported" } })
    const { results: rows } = await app.catalogue.prepare("SELECT * FROM course_reports").all()
    expect(rows).toMatchObject([{ course_id: MENO, ...sent }])
    expect(JSON.stringify(rows)).not.toContain((await app.learnerFor("bob")).learnerId)
    expect((await post("bob", "/api/catalogue/missing/report", sent)).status).toBe(404)
  })
})

describe("a course's texts", () => {
  it("lists them, reads a passage by its reference, and searches them", async () => {
    const { catalogue, owner, read } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    const { body: listed } = await read("nobody", `/api/courses/${MENO}/sources`)
    expect(listed.sources).toMatchObject([{ title: "Meno", referenceScheme: "stephanus" }])
    const base = `/api/courses/${MENO}/sources/${listed.sources[0].sourceId}/passage`

    const { body: passage } = await read("nobody", `${base}?ref=80d-80e`)
    expect(passage.units.map(({ ref }: { ref: string }) => ref)).toEqual(["80d", "80e"])
    expect(passage.units[0].text).toMatch(/^And now I know not what virtue is/)
    expect(passage.nextRef).toBeNull()
    expect(await read("nobody", `${base}?ref=99a`)).toMatchObject({ status: 404, body: { _tag: "UnknownPassage" } })
    expect(await read("nobody", `${base}?ref=virtue`)).toMatchObject({ status: 404, body: { _tag: "UnknownPassage" } })
    expect(await read("nobody", base)).toMatchObject({ status: 422, body: { field: "ref" } })
    const elsewhere = await read("nobody", `/api/courses/${MENO}/sources/nothing/passage?ref=80d`)
    expect(elsewhere).toMatchObject({ status: 404, body: { _tag: "UnknownSource" } })

    const { body: found } = await read("nobody", `/api/courses/${MENO}/corpus/search?query=sluggard&limit=2`)
    expect(found.passages[0]).toMatchObject({ ref: "81d", title: "Meno", sourceId: listed.sources[0].sourceId })
    expect(found.passages[0].snippet).toContain("sluggard")
    expect((await read("nobody", `/api/courses/${MENO}/corpus/search?query=`)).status).toBe(422)
  })

  it("reads a whole text, from the first of its units to the last", async () => {
    const { catalogue, owner, read } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    const { body: listed } = await read("nobody", `/api/courses/${MENO}/sources`)
    const [source] = listed.sources
    const { body: whole, status } = await read("nobody", `/api/courses/${MENO}/sources/${source.sourceId}`)
    expect(status).toBe(200)
    expect(whole.source).toEqual(source)
    const refs = whole.units.map(({ ref }: { ref: string }) => ref)
    expect(refs).toEqual([...new Set(refs)])
    expect(refs.indexOf("80d")).toBe(refs.indexOf("80e") - 1)
    const missing = await read("nobody", `/api/courses/${MENO}/sources/nothing`)
    expect(missing).toMatchObject({ status: 404, body: { _tag: "UnknownSource" } })
  })

  it("keeps a private course's texts to its owner, and to their own pages", async () => {
    const { catalogue, owner, read, send } = await started()
    const courseId = CourseId.make("secret")
    const text = { title: "Notes", edition: "", translator: "", licence: "Mine", text: "# One\n\nA hidden thought." }
    const how = { referenceScheme: "heading", includeOriginal: false, originalText: null } as const
    await catalogue.runPromise(
      CourseStore.use((store) =>
        Effect.andThen(
          store.createSharedCourse({ ...MENO_COURSE, courseId, owner: owner.learnerId }),
          store.addSource({ ...text, ...how, courseId, owner: owner.learnerId })
        )
      )
    )
    expect((await read("ada", "/api/courses/secret/corpus/search?query=hidden")).body.passages).toHaveLength(1)
    const { body: own } = await read("ada", "/api/courses/secret/sources")
    for (const path of ["sources", `sources/${own.sources[0].sourceId}`, "corpus/search?query=hidden"]) {
      for (const who of ["bob", "nobody"] as const) {
        expect((await read(who, `/api/courses/secret/${path}`)).status, `${who} ${path}`).toBe(404)
      }
      const embedded = await send("ada", `/api/courses/secret/${path}`, { headers: { "sec-fetch-site": "cross-site" } })
      expect(embedded.status, path).toBe(404)
    }
  })

  it("gives a learner's own course with no texts an empty list", async () => {
    const run = await started()
    await makeOwnCourse(run)
    expect(await run.read("ada", "/api/courses/logic/sources")).toEqual({ status: 200, body: { sources: [] } })
    expect((await run.read("ada", "/api/courses/logic/corpus/search?query=and")).body).toEqual({ passages: [] })
    expect((await run.read("bob", "/api/courses/logic/sources")).status).toBe(404)
  })
})
