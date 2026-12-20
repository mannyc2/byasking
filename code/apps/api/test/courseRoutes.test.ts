import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { Effect, Layer, ManagedRuntime, Schema } from "effect"
import { Digest } from "effect/crypto"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { BeatCheck, CorpusSearchLive, CourseDb, CourseStoreLive, VectorIndex } from "@tutor/course"
import { COURSE_MIGRATIONS_DIR } from "@tutor/course/db/memory"
import { MENO_COURSE, seedMeno } from "@tutor/course/seeds/meno"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { CourseId, SkillId } from "@tutor/domain"
import { AppRoutes } from "../src/app.ts"
import { CourseDetails, CourseRoutes } from "../src/http/courseRoutes.ts"
import { fakeD1 } from "./support/fakeD1.ts"
import { makeTestApp, ORIGIN } from "./support/harness.ts"

const MENO = MENO_COURSE.courseId
const eventId = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`
type Who = "ada" | "bob" | "nobody"

/** The catalogue over a fake D1 with its own migrations, so every call goes through the driver production uses. */
const catalogueOnD1 = () => {
  const { d1 } = fakeD1()
  for (const name of readdirSync(COURSE_MIGRATIONS_DIR).toSorted()) {
    void d1.exec(readFileSync(join(COURSE_MIGRATIONS_DIR, name, "migration.sql"), "utf8"))
  }
  return BeatCheck.layer.pipe(
    Layer.provideMerge(CourseStoreLive),
    Layer.provideMerge(CorpusSearchLive),
    Layer.provideMerge(CourseDb.layerD1(d1)),
    Layer.provide(VectorIndex.none),
    Layer.provideMerge(Digest.layerWebCrypto)
  )
}

/** The whole app with the catalogue's routes beside the rest, and the Meno shared by someone who isn't Ada or Bob. */
const start = async () => {
  const app = makeTestApp()
  const catalogue = ManagedRuntime.make(catalogueOnD1())
  const owner = await app.learnerFor("ada")
  const services = await catalogue.context()
  const handler = await app.runtime.runPromise(
    Effect.gen(function* () {
      const scope = yield* Effect.scope
      const routes = Layer.mergeAll(AppRoutes, CourseRoutes).pipe(Layer.provide(Layer.succeedContext(services)))
      return yield* HttpRouter.toHttpEffect(routes).pipe(Effect.provideService(Effect.scope as never, scope as never))
    }).pipe(Effect.scoped)
  )
  const send = async (who: Who, path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    if (who !== "nobody") headers.set("cookie", `test_session=${who}`)
    const request = HttpServerRequest.fromWeb(new Request(new URL(path, ORIGIN), { ...init, headers }))
    return app.runtime.runPromise(
      handler.pipe(
        Effect.provideService(HttpServerRequest.HttpServerRequest, request),
        Effect.map((response) => HttpServerResponse.toWeb(response)),
        Effect.scoped
      )
    )
  }
  const read = async (who: Who, path: string) => {
    const response = await send(who, path)
    return { status: response.status, body: (await response.json()) as any }
  }
  const post = async (who: Who, path: string, body: unknown, headers: Record<string, string> = { origin: ORIGIN }) => {
    const response = await send(who, path, { method: "POST", body: JSON.stringify(body), headers })
    return { status: response.status, body: (await response.json()) as any }
  }
  const dispose = async () => {
    await catalogue.dispose()
    await app.dispose()
  }
  return { app, catalogue, dispose, owner, post, read, send }
}

let running: Awaited<ReturnType<typeof start>> | undefined
const started = async () => (running = await start())
afterEach(async () => {
  await running?.dispose()
  running = undefined
})

/** Ada's own course in her own store, as an agent makes one. */
const makeOwnCourse = async ({ app, owner }: Awaited<ReturnType<typeof start>>) => {
  const { courseId, skills, title } = {
    courseId: CourseId.make("logic"),
    title: "Logic",
    skills: [SkillId.make("tables")]
  }
  const { learnerPorts } = await import("@tutor/learner-store")
  const { store } = learnerPorts(app.objectOf(owner.learnerId), {
    learnerId: owner.learnerId,
    tokenId: "web:test" as never,
    client: "web",
    agent: "web",
    scopes: ["tutor:manage"],
    jurisdiction: "g"
  })
  await app.runtime.runPromise(
    store.createCourse({
      eventId: eventId(900) as never,
      courseId,
      title,
      skills: skills.map((id) => ({ id, name: "Truth tables", prerequisites: [] }))
    })
  )
}

describe("GET /api/catalogue", () => {
  it("lists public courses for anyone, and finds them by words", async () => {
    const { catalogue, owner, read, send } = await started()
    expect((await read("nobody", "/api/catalogue")).body).toEqual({ courses: [], nextAfter: null })
    await catalogue.runPromise(seedMeno(owner.learnerId))
    const { body, status } = await read("nobody", "/api/catalogue?q=plato%20MENO")
    expect(status).toBe(200)
    const { courseId, description, title } = MENO_COURSE
    expect(body.courses).toEqual([{ courseId, title, description, version: 1, skills: 5, sources: 1 }])
    expect((await read("nobody", "/api/catalogue?q=aristotle")).body.courses).toEqual([])
    expect((await send("nobody", "/api/catalogue")).headers.get("cache-control")).toBe("no-store")
  })

  it("pages, and says what is wrong with an address it can't read", async () => {
    const { catalogue, owner, read } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    expect((await read("nobody", "/api/catalogue?limit=1")).body.courses).toHaveLength(1)
    expect((await read("nobody", `/api/catalogue?after=${MENO}`)).body.courses).toEqual([])
    const { body, status } = await read("nobody", "/api/catalogue?limit=many")
    expect(status).toBe(422)
    expect(body).toMatchObject({ _tag: "TextRejected", field: "limit", message: expect.stringContaining("limit") })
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

describe("who may write", () => {
  it("refuses a visitor, another site and a call that won't say where it's from, and changes nothing", async () => {
    const { catalogue, owner, post, read } = await started()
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
      expect(forged, name).toMatchObject({ status: 403, body: { error: "cross_origin" } })
      expect((await post("ada", path, body, {})).status, name).toBe(403)
    }
    expect((await read("nobody", `/api/catalogue/${MENO}/counts`)).status).toBe(401)
    expect((await read("nobody", `/api/catalogue/${MENO}`)).body.course.visibility).toBe("public")
    expect((await read("ada", `/api/catalogue/${MENO}/counts`)).body.enrolled).toBe(0)
  })

  it("is 422 for a body it can't read, naming the field", async () => {
    const { catalogue, owner, post, send } = await started()
    await catalogue.runPromise(seedMeno(owner.learnerId))
    const path = `/api/catalogue/${MENO}/report`
    const wrong = await post("bob", path, { reason: "dull" })
    expect(wrong).toMatchObject({ status: 422, body: { _tag: "TextRejected", field: "reason" } })
    const garbled = await send("bob", path, { method: "POST", body: "{", headers: { origin: ORIGIN } })
    expect(garbled.status).toBe(422)
    expect((await post("bob", path, [])).status).toBe(422)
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
    const rows = await catalogue.runPromise(CourseDb.use(({ db }) => db.all("SELECT * FROM course_reports")))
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

    const { body: found } = await read("nobody", `/api/courses/${MENO}/corpus/search?q=sluggard&limit=2`)
    expect(found.passages[0]).toMatchObject({ ref: "81d", title: "Meno", sourceId: listed.sources[0].sourceId })
    expect(found.passages[0].snippet).toContain("sluggard")
    expect((await read("nobody", `/api/courses/${MENO}/corpus/search?q=`)).status).toBe(422)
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
    expect((await read("ada", "/api/courses/secret/corpus/search?q=hidden")).body.passages).toHaveLength(1)
    for (const path of ["sources", "corpus/search?q=hidden"]) {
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
    expect((await run.read("ada", "/api/courses/logic/corpus/search?q=and")).body).toEqual({ passages: [] })
    expect((await run.read("bob", "/api/courses/logic/sources")).status).toBe(404)
  })
})
