import { Effect } from "effect"
import { describe, expect, it } from "vitest"
import type { CourseAuthor, DraftRequest, MapRequest, TextRequest } from "@tutor/agent"
import { SkillId } from "@tutor/domain"
import { ORIGIN } from "./support/harness.ts"
import { eventId, startStudio } from "./support/studio.ts"

const PROOFS = {
  _tag: "AddSkill",
  skillId: SkillId.make("proofs"),
  name: "Write a proof",
  prerequisites: [SkillId.make("tables")],
  after: null
} as const

const TABLES = { id: SkillId.make("tables"), name: "Read a truth table", prerequisites: [] }

/** The whole app: Ada with a course of her own called "logic", and the Meno in the catalogue as hers. */
const start = async (author?: CourseAuthor["Service"]) => {
  const { ada, app } = await startStudio(author === undefined ? {} : { author })
  const post = async (who: "ada" | "bob" | "nobody", path: string, body: unknown) => {
    const headers = new Headers({ origin: ORIGIN, "content-type": "application/json" })
    if (who !== "nobody") headers.set("cookie", `test_session=${who}`)
    const response = await app.call(path, { method: "POST", body: JSON.stringify(body), headers })
    return { status: response.status, body: (await response.json()) as any }
  }
  return { ada, app, post }
}

/** An author that answers the same every time, and keeps what it was asked. */
const scriptedAuthor = () => {
  const asked: Array<DraftRequest | MapRequest | TextRequest> = []
  const description = { title: "Meno", author: "Plato", translator: "", edition: "", licence: "" }
  const author: CourseAuthor["Service"] = {
    draft: (request) => Effect.sync(() => (asked.push(request), { title: "Logic", skills: [TABLES] })),
    propose: (request) => Effect.sync(() => (asked.push(request), { say: "A proof comes next.", changes: [PROOFS] })),
    describe: (request) => Effect.sync(() => (asked.push(request), description))
  }
  return { asked, author, description }
}

describe("POST /api/courses/draft", () => {
  const path = "/api/courses/draft"

  it("plans a course from a goal for whoever is signed in, and saves nothing", async () => {
    const { asked, author } = scriptedAuthor()
    const { ada, post } = await start(author)
    expect(await post("ada", path, { goal: " Think clearly " })).toEqual({
      status: 200,
      body: { title: "Logic", skills: [TABLES] }
    })
    expect(asked).toEqual([{ learnerId: ada.learnerId, goal: "Think clearly" }])
    expect((await post("nobody", path, { goal: "Think clearly" })).status).toBe(401)
    expect((await post("ada", path, { goal: "  " })).status).toBe(422)
    expect((await post("ada", path, { goal: "a".repeat(501) })).status).toBe(422)
    expect(asked).toHaveLength(1)
  })

  it("says so when nobody pays for the model", async () => {
    const { post } = await start()
    expect(await post("ada", path, { goal: "Think clearly" })).toMatchObject({
      status: 402,
      body: { _tag: "NotEntitled", use: "draft" }
    })
  })
})

describe("POST /api/courses/:courseId/map/propose", () => {
  const path = "/api/courses/logic/map/propose"
  const question = { message: "What should come next?", earlier: [{ by: "author", text: "Hello." }] }

  it("proposes changes to the author's own map that they can then save, and saves nothing itself", async () => {
    const { asked, author } = scriptedAuthor()
    const { ada, post } = await start(author)
    expect(await post("ada", path, question)).toEqual({
      status: 200,
      body: { say: "A proof comes next.", version: 1, changes: [PROOFS] }
    })
    expect(asked).toEqual([
      {
        learnerId: ada.learnerId,
        map: {
          courseId: "logic",
          title: "Logic",
          version: 1,
          skills: [{ id: "tables", name: "Truth tables", prerequisites: [] }]
        },
        ...question
      }
    ])
    // Still at version 1, so the proposal wrote nothing.
    const saved = await post("ada", "/api/courses/logic/skills", {
      eventId: eventId(1),
      expectedVersion: 1,
      edit: PROOFS
    })
    expect(saved).toMatchObject({ status: 200, body: { version: 2 } })
  })

  it("asks the model nothing about a course that isn't the caller's, or for an empty message", async () => {
    const { asked, author } = scriptedAuthor()
    const { post } = await start(author)
    expect((await post("nobody", path, question)).status).toBe(401)
    expect(await post("bob", path, question)).toMatchObject({ status: 404, body: { _tag: "UnknownCourse" } })
    expect((await post("ada", path, { ...question, message: " " })).status).toBe(422)
    expect((await post("ada", path, { ...question, earlier: Array(13).fill(question.earlier[0]) })).status).toBe(422)
    expect(asked).toEqual([])
  })

  it("says so when nobody pays for the model", async () => {
    const { post } = await start()
    expect(await post("ada", path, question)).toMatchObject({ status: 402, body: { _tag: "NotEntitled" } })
  })
})

describe("POST /api/courses/:courseId/sources/describe", () => {
  const path = "/api/courses/logic/sources/describe"
  const text = { opening: "MENO\nBy Plato", fileName: "meno.txt" }

  it("describes a text for the course's author alone", async () => {
    const { asked, author, description } = scriptedAuthor()
    const { ada, post } = await start(author)
    expect(await post("ada", path, text)).toEqual({ status: 200, body: description })
    expect(asked).toEqual([{ learnerId: ada.learnerId, ...text }])
    expect(await post("bob", path, text)).toMatchObject({ status: 404, body: { _tag: "UnknownCourse" } })
    expect((await post("ada", path, { opening: "x".repeat(6001) })).status).toBe(422)
    expect(asked).toHaveLength(1)
  })

  it("says so when nobody pays for the model", async () => {
    const { post } = await start()
    expect(await post("ada", path, text)).toMatchObject({ status: 402, body: { _tag: "NotEntitled" } })
  })
})
