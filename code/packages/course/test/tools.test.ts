import { describe, expect } from "@effect/vitest"
import { Context, Duration, Effect, Layer, Schema } from "effect"
import { Digest } from "effect/crypto"
import { TestClock } from "effect/testing"
import { createCourse, LearnerStore } from "@tutor/core"
import { findCourse } from "@tutor/core/capabilities/catalogue"
import { passageFor } from "@tutor/core/capabilities/corpus"
import type { CorpusSearch } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { CourseId, type LearnerId, SkillId } from "@tutor/domain"
import * as world from "../../core/test/world.ts"
import { testOver } from "../../domain/test/effectTest.ts"
import { ada, bob, catalogue } from "./support.ts"

/** A learner's agent, on the tutor's own tools. Everyone who connects shares one catalogue, and has their own courses. */
const connect = (learnerId: LearnerId) =>
  Effect.gen(function* () {
    const catalogue = Layer.succeedContext(yield* Effect.context<CourseStore | CorpusSearch | Digest.Digest>())
    const agent = yield* world.connect({ caller: world.principal(["tutor:manage"], { learnerId }), catalogue })
    const call = (name: string, args: Record<string, unknown> = {}) =>
      Effect.map(agent.call(name, args), ({ content: [first], isError, structuredContent }) => ({
        isError: isError === true,
        data: structuredContent as any,
        text: first?.type === "text" ? first.text : ""
      }))
    return { call, courses: Context.get(agent.services, LearnerStore) }
  })

const { course, newCourse, uuid } = world
const dialogue = {
  courseId: course,
  title: "Meno",
  licence: "Public domain",
  referenceScheme: "stephanus",
  text: "[80d] And now I know not what virtue is. [80e] You argue that a man cannot enquire. [81a] I think not."
}
const going = { courseId: course, visibility: "public", rightsConfirmed: true }

const makeLogic = (courses: LearnerStore["Service"]) =>
  Effect.flatMap(Schema.decodeEffect(createCourse.spec.input)(newCourse), courses.createCourse)

/** Ada's course with one text, public, as her agent makes it. Gives the catalogue's id for it. */
const shareLogic = Effect.gen(function* () {
  const owner = yield* connect(ada)
  yield* makeLogic(owner.courses)
  yield* owner.call("add_source", dialogue)
  const { data } = yield* owner.call("publish_course", going)
  return { owner, shared: CourseId.make(data.courseId) }
})
const test = testOver(Layer.merge(catalogue(), Digest.layerWebCrypto))

describe("the catalogue's tools", () => {
  test("take a course from its first text to a stranger's copy of it", function* () {
    const { owner, shared } = yield* shareLogic
    expect(shared).toMatch(/^logic-[0-9a-f]{12}$/)
    const reader = yield* connect(bob)
    const listed = yield* reader.call("browse_courses", { query: "logic" })
    expect(listed.data.courses).toMatchObject([{ courseId: shared, title: "Logic", version: 1, skills: 2, sources: 1 }])

    const copied = yield* reader.call("copy_course", { eventId: uuid(2), courseId: shared })
    expect(copied.data).toEqual({ courseId: shared, title: "Logic", skills: 2, version: 1 })
    expect((yield* reader.courses.getCourse({ courseId: shared })).skills).toHaveLength(2)
    const again = yield* reader.call("copy_course", { eventId: uuid(3), courseId: shared })
    expect(again.data.version).toBeNull()

    const counts = yield* owner.call("get_course_counts", { courseId: course })
    expect(counts.data).toEqual({ enrolled: 1, activeThisWeek: 0, finished: 0 })
    expect(JSON.stringify(counts)).not.toContain(bob)
    const peek = yield* reader.call("get_course_counts", { courseId: shared })
    expect(peek).toMatchObject({ isError: true, text: expect.stringContaining("belongs to someone else") })
  })

  test("search a course's texts, and read what they found word for word", function* () {
    const { owner, shared } = yield* shareLogic
    const reader = yield* connect(bob)
    const { data } = yield* reader.call("search_corpus", { courseId: shared, query: "Can a man enquire?" })
    expect(data.passages[0]).toMatchObject({ title: "Meno", ref: "80e" })
    const { sourceId } = data.passages[0]
    const passage = yield* reader.call("get_passage", { courseId: shared, sourceId, ref: "80d-e" })
    expect(passage.data.units.map(({ text }: { text: string }) => text)).toEqual([
      "And now I know not what virtue is.",
      "You argue that a man cannot enquire."
    ])
    expect(passage.data.nextRef).toBeNull()
    const missing = yield* reader.call("get_passage", { courseId: shared, sourceId, ref: "99a" })
    expect(missing).toMatchObject({ isError: true, text: expect.stringMatching(/There is no 99a .*Fix:/) })
    // The owner goes by their own name for the course, and the same text isn't taken in twice.
    const own = yield* owner.call("add_source", dialogue)
    expect(own.data).toMatchObject({ reused: true, source: { sourceId, status: "ready" } })
  })

  test("read a long passage on from where the last answer stopped", function* () {
    const { owner } = yield* shareLogic
    yield* TestClock.adjust(Duration.minutes(1))
    const pages = Array.from({ length: 60 }, (_, i) => `[${i + 100}a] Page ${i + 100}.`).join(" ")
    const { data } = yield* owner.call("add_source", { ...dialogue, title: "Long", text: pages })
    const { sourceId } = data.source
    const store = yield* CourseStore
    const viewer = { learnerId: ada, courses: owner.courses }
    const first = yield* passageFor(viewer, { courseId: course, sourceId, ref: "100-159" })
    expect([first.units.length, first.nextRef]).toEqual([50, "150a"])
    const rest = yield* passageFor(viewer, { courseId: course, sourceId, ref: `${first.nextRef}-159a` })
    expect([rest.units.length, rest.nextRef]).toEqual([10, null])
    // It was added after the course was shared, so it is still the owner's alone.
    const { courseId } = yield* findCourse(ada, course)
    expect(yield* store.listSources({ courseId, viewer: ada })).toHaveLength(2)
    expect(yield* Effect.flip(passageFor(null, { courseId, sourceId, ref: "100" }))).toMatchObject({
      _tag: "UnknownSource"
    })
  })

  test("go public only with the learner's word, and say what to do without it", function* () {
    const owner = yield* connect(ada)
    yield* makeLogic(owner.courses)
    const refused = yield* owner.call("publish_course", { ...going, rightsConfirmed: false })
    expect(refused).toMatchObject({ isError: true, text: expect.stringContaining("Fix: ask the learner") })
    expect((yield* owner.call("browse_courses")).data.courses).toEqual([])
    const unmarked = yield* owner.call("add_source", { ...dialogue, text: "No marks." })
    expect(unmarked).toMatchObject({
      isError: true,
      text: expect.stringContaining("text has no stephanus references")
    })
    const bracketed = yield* owner.call("add_source", { ...dialogue, title: "Meno]] [[Phaedo" })
    expect(bracketed.isError).toBe(true)
  })

  test("leave a copy alone when the owner changes the course", function* () {
    const { owner, shared } = yield* shareLogic
    const reader = yield* connect(bob)
    yield* reader.call("copy_course", { eventId: uuid(2), courseId: shared })
    yield* TestClock.adjust(Duration.minutes(1))
    yield* owner.call("add_source", { ...dialogue, title: "More", text: "[1a] More." })
    const second = yield* owner.call("publish_course", { ...going, summary: "One more text." })
    expect(second.data).toMatchObject({ courseId: shared, version: 2 })
    const store = yield* CourseStore
    const versions = yield* store.listCourseVersions({ courseId: shared, viewer: bob })
    expect(versions.map(({ summary, version }) => [version, summary])).toEqual([
      [2, "One more text."],
      [1, ""]
    ])
    expect((yield* reader.courses.getCourse({ courseId: shared })).skills).toHaveLength(2)
  })

  test("find saved beats, the pinned one first, by skill or by citation", function* () {
    const { shared } = yield* shareLogic
    const store = yield* CourseStore
    const beat = { courseId: shared, owner: ada, skillId: SkillId.make("tables"), payload: { text: "?" } }
    yield* store.saveBeat({ ...beat, title: "Pinned", refs: ["Meno 80d"], pinned: true })
    yield* store.saveBeat({ ...beat, title: "Newer", refs: ["Meno 80e"], pinned: false })
    const stranger = yield* Effect.flip(store.saveBeat({ ...beat, owner: bob, title: "", refs: [], pinned: false }))
    expect(stranger).toMatchObject({ _tag: "NotCourseOwner" })
    const reader = yield* connect(bob)
    const titles = (args: Record<string, unknown>) =>
      Effect.map(reader.call("find_beats", { courseId: shared, ...args }), ({ data }) =>
        data.beats.map(({ title }: { title: string }) => title)
      )
    expect(yield* titles({})).toEqual(["Pinned", "Newer"])
    expect(yield* titles({ ref: "Meno 80e" })).toEqual(["Newer"])
    expect(yield* titles({ skillId: "proofs" })).toEqual([])
  })

  test("keep a private course unknown, and take a report of one anyone can see", function* () {
    const { owner, shared } = yield* shareLogic
    const reader = yield* connect(bob)
    const report = { courseId: shared, reason: "copyright" }
    expect((yield* reader.call("report_course", report)).data).toEqual({ outcome: "reported" })
    yield* owner.call("publish_course", { ...going, visibility: "private" })
    const missing = yield* reader.call("search_corpus", { courseId: "missing", query: "virtue" })
    const hidden = yield* reader.call("search_corpus", { courseId: shared, query: "virtue" })
    expect(hidden.isError).toBe(true)
    expect(hidden.text).toBe(missing.text.replace("missing", shared))
    expect((yield* reader.call("report_course", report)).isError).toBe(true)
    // Its owner still reads it.
    expect((yield* owner.call("search_corpus", { courseId: course, query: "virtue" })).data.passages).toHaveLength(1)
  })
})
