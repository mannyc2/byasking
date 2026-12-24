import { describe, expect } from "@effect/vitest"
import { DateTime, Duration, Effect } from "effect"
import { TestClock } from "effect/testing"
import { CourseId, CourseVersion, LearnerId, SkillId } from "@tutor/domain"
import type { CountEvent } from "@tutor/core/ports/courseRules"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { MENO_COURSE, seedMeno } from "../src/seeds/meno.ts"
import {
  ada,
  bob,
  catalogue,
  courseId,
  habit,
  newCourse,
  newSource,
  publishing,
  query,
  skills,
  virtue
} from "./support.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const asAda = { courseId, viewer: ada }
const asBob = { courseId, viewer: bob }
const later = TestClock.adjust(Duration.minutes(1))

const test = testOver(catalogue())

describe("migrations", () => {
  test("make the catalogue's tables on an empty database", function* () {
    const tables = yield* query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'chunks_fts_%' ORDER BY name"
    )
    expect(tables.map(({ name }) => name)).toEqual([
      "chunks",
      "chunks_fts",
      "course_counts",
      "course_learners",
      "course_reports",
      "course_versions",
      "courses",
      "shared_beats",
      "sources"
    ])
    const applied = yield* query<{ name: string }>("SELECT name FROM __drizzle_migrations ORDER BY name")
    expect(applied.map(({ name }) => name.slice(15))).toEqual(["catalogue", "chunks_fts", "course_learners"])
  })

  test("keep the full-text index in step with the chunks", function* () {
    yield* seedMeno(ada)
    const count = (table: string) => query<{ n: number }>(`SELECT count(*) AS n FROM ${table}`)
    expect(yield* count("chunks_fts")).toEqual(yield* count("chunks"))
    yield* query("DELETE FROM chunks WHERE ref <> '80d'")
    expect(yield* count("chunks_fts")).toEqual([{ n: 1 }])
  })
})

describe("CourseStore", () => {
  test("creates a course once, private, and unknown to everyone else", function* () {
    const store = yield* CourseStore
    const made = yield* store.createSharedCourse(newCourse)
    const { description, title } = newCourse
    const draft = { courseId, title, description, visibility: "private", version: 1, skills, publishedAt: null }
    expect(made).toEqual({ ...draft, mine: true })
    expect(yield* store.createSharedCourse({ ...newCourse, title: "Another" })).toEqual(made)
    for (const viewer of [bob, null]) {
      expect(yield* Effect.flip(store.getSharedCourse({ courseId, viewer }))).toMatchObject({ _tag: "UnknownCourse" })
    }
    // Someone else's id gives nothing away either.
    const taken = yield* Effect.flip(store.createSharedCourse({ ...newCourse, owner: bob }))
    expect(taken).toMatchObject({ _tag: "UnknownCourse" })
    const loop = [{ id: virtue, name: "Virtue", prerequisites: [virtue] }]
    const other = { ...newCourse, courseId: CourseId.make("loop"), skills: loop }
    expect(yield* Effect.flip(store.createSharedCourse(other))).toMatchObject({ _tag: "InvalidSkillMap" })
  })

  test("goes public only when the owner confirms the rights", function* () {
    const store = yield* CourseStore
    yield* store.createSharedCourse(newCourse)
    const refused = yield* Effect.flip(store.publishCourse(publishing({ rightsConfirmed: false })))
    expect(refused).toMatchObject({ _tag: "RightsNotConfirmed" })
    expect(yield* store.getSharedCourse(asAda)).toMatchObject({ visibility: "private", publishedAt: null })
    const rights = "SELECT rights_confirmed_at IS NOT NULL AS confirmed FROM courses"
    expect(yield* query(rights)).toEqual([{ confirmed: 0 }])

    yield* store.publishCourse(publishing({ visibility: "link", rightsConfirmed: false }))
    expect(yield* store.getSharedCourse({ courseId, viewer: null })).toMatchObject({
      visibility: "link",
      mine: false
    })
    expect((yield* store.listPublicCourses({ query: "", limit: 10 })).courses).toEqual([])

    yield* store.publishCourse(publishing())
    expect(yield* query(rights)).toEqual([{ confirmed: 1 }])
    expect((yield* store.listPublicCourses({ query: "", limit: 10 })).courses).toHaveLength(1)
    const stranger = yield* Effect.flip(store.publishCourse(publishing({ owner: bob })))
    expect(stranger).toMatchObject({ _tag: "NotCourseOwner" })
  })

  test("pins a copy to a version that no later publish changes", function* () {
    const store = yield* CourseStore
    yield* store.createSharedCourse(newCourse)
    expect(yield* Effect.flip(store.copyCourse(asAda))).toMatchObject({ _tag: "UnknownCourse" })
    yield* store.publishCourse(publishing({ summary: "First." }))
    const copy = yield* store.copyCourse(asBob)
    expect(copy).toEqual({ courseId, version: 1, title: "Ethics", skills })

    yield* later
    const grown = [...skills, { id: SkillId.make("mean"), name: "Find the mean", prerequisites: [habit] }]
    const second = yield* store.publishCourse(publishing({ skills: grown, title: "Ethics II", summary: "The mean." }))
    expect(second.version).toBe(2)
    // Publishing the same thing again makes no version.
    yield* later
    expect((yield* store.publishCourse(publishing({ summary: "Nothing new." }))).version).toBe(2)

    const versions = yield* store.listCourseVersions(asBob)
    expect(versions.map(({ summary, title, version }) => [version, title, summary])).toEqual([
      [2, "Ethics II", "The mean."],
      [1, "Ethics", "First."]
    ])
    expect(versions[1]?.skills).toEqual(copy.skills)
    expect((yield* store.copyCourse(asBob)).version).toBe(CourseVersion.make(2))
  })

  test("browses public courses by words, newest first, a page at a time", function* () {
    const store = yield* CourseStore
    for (const name of ["Logic", "Plato's Meno", "Plato's 100% Republic", "Ethics"]) {
      const id = CourseId.make(name.toLowerCase().replace(/[^a-z]+/g, "-"))
      yield* store.createSharedCourse({ ...newCourse, courseId: id, title: name, description: `About ${name}` })
      yield* store.publishCourse(publishing({ courseId: id }))
      yield* later
    }
    const titles = (text: string, after?: CourseId) =>
      Effect.map(store.listPublicCourses({ query: text, limit: 3, after }), ({ courses, nextAfter }) => {
        return { titles: courses.map(({ title }) => title), nextAfter }
      })
    const first = yield* titles("")
    expect(first).toEqual({ titles: ["Ethics", "Plato's 100% Republic", "Plato's Meno"], nextAfter: "plato-s-meno" })
    expect(yield* titles("", first.nextAfter ?? undefined)).toEqual({ titles: ["Logic"], nextAfter: null })
    expect((yield* titles("PLATO meno")).titles).toEqual(["Plato's Meno"])
    expect((yield* titles("100%")).titles).toEqual(["Plato's 100% Republic"])
    expect((yield* titles("%")).titles).toEqual(["Plato's 100% Republic"])
    expect((yield* titles("_")).titles).toEqual([])
  })

  test("keeps an owner's totals, and nothing about who is in them", function* () {
    const store = yield* CourseStore
    yield* store.createSharedCourse(newCourse)
    yield* store.publishCourse(publishing())
    const record = (event: CountEvent) => store.recordAnonymousCountEvent({ courseId, event })
    for (const event of ["enrolled", "enrolled", "enrolled", "left", "active", "active", "finished"] as const) {
      yield* record(event)
    }
    yield* store.copyCourse(asBob)
    const owned = { courseId, owner: ada }
    const counts = yield* store.getOwnerCounts(owned)
    expect(counts).toEqual({ enrolled: 2, activeThisWeek: 2, finished: 1 })
    expect(Object.keys(counts).toSorted()).toEqual(["activeThisWeek", "enrolled", "finished"])
    expect(Object.values(counts).every(Number.isInteger)).toBe(true)

    const columns = yield* query<{ name: string; type: string }>(
      "SELECT name, type FROM pragma_table_info('course_counts')"
    )
    expect(columns.map(({ name, type }) => `${name} ${type}`)).toEqual([
      "course_id TEXT",
      "enrolled_count INTEGER",
      "active_week_bucket INTEGER",
      "active_week_count INTEGER",
      "finished_count INTEGER"
    ])
    // Bob copied the course, so this is where an id would turn up.
    for (const table of ["course_counts", "courses", "course_versions", "sources", "shared_beats", "course_reports"]) {
      expect(JSON.stringify(yield* query(`SELECT * FROM ${table}`)), table).not.toContain(bob)
    }
    expect(JSON.stringify(yield* query("SELECT * FROM course_counts"))).not.toContain("lrn_")

    expect(yield* Effect.flip(store.getOwnerCounts({ courseId, owner: bob }))).toMatchObject({
      _tag: "NotCourseOwner"
    })

    // A new week starts from nothing, and no count goes below it.
    yield* TestClock.adjust(Duration.days(7))
    expect(yield* store.getOwnerCounts(owned)).toEqual({ enrolled: 2, activeThisWeek: 0, finished: 1 })
    yield* record("active")
    yield* record("unfinished")
    yield* record("unfinished")
    expect(yield* store.getOwnerCounts(owned)).toEqual({ enrolled: 2, activeThisWeek: 1, finished: 0 })
    yield* store.recordAnonymousCountEvent({ courseId: CourseId.make("gone"), event: "enrolled" })
  })

  test("shows only who asked to be shown, the reader first, and lets them go", function* () {
    const store = yield* CourseStore
    yield* store.createSharedCourse(newCourse)
    const learning = { courseId, skillId: habit, learned: 1 }
    const names = (seen: typeof asAda) =>
      Effect.map(store.listLearners({ ...seen, limit: 12 }), (learners) => learners.map(({ name }) => name))
    // Nobody can be shown on a course they can't open.
    const refused = yield* Effect.flip(store.showLearner({ ...learning, learnerId: bob, name: "Bo" }))
    expect(refused._tag).toBe("UnknownCourse")
    yield* store.publishCourse({ courseId, owner: ada, visibility: "link", rightsConfirmed: false, summary: "" })
    yield* store.showLearner({ ...learning, learnerId: ada, name: "Ada" })
    yield* later
    yield* store.showLearner({ ...learning, learnerId: bob, name: "Bo" })
    expect([yield* names(asAda), yield* names(asBob)]).toEqual([
      ["Ada", "Bo"],
      ["Bo", "Ada"]
    ])
    yield* store.showLearner({ ...learning, learnerId: bob, name: "Bo", skillId: null, learned: 9 })
    expect(yield* store.listLearners({ ...asBob, limit: 1 })).toEqual([
      { learnerId: bob, name: "Bo", skillId: null, learned: 9 }
    ])
    yield* store.hideLearner({ courseId, learnerId: ada })
    expect(yield* names(asAda)).toEqual(["Bo"])
    yield* store.forgetLearner(bob)
    expect(yield* names(asAda)).toEqual([])
    // Made private again, it's gone for everyone else, and so is who is on it.
    yield* store.publishCourse({ courseId, owner: ada, visibility: "private", rightsConfirmed: false, summary: "" })
    expect((yield* Effect.flip(names(asBob)))._tag).toBe("UnknownCourse")
  })

  test("stores a report without who made it", function* () {
    const store = yield* CourseStore
    yield* store.createSharedCourse(newCourse)
    const report = { ...asBob, reason: "copyright", details: "This is my book." } as const
    expect(yield* Effect.flip(store.reportCourse(report))).toMatchObject({ _tag: "UnknownCourse" })
    yield* store.publishCourse(publishing())
    yield* store.reportCourse(report)
    yield* store.reportCourse(report)
    const rows = yield* query("SELECT * FROM course_reports")
    expect(rows).toHaveLength(2)
    expect(rows[0]).toEqual({
      report_id: expect.stringMatching(/^[0-9a-f]{32}$/),
      course_id: courseId,
      reason: "copyright",
      details: "This is my book.",
      created_at: 0
    })
  })
})

describe("sources", () => {
  test("stores a text once, and reuses it in the same course and in others", function* () {
    const store = yield* CourseStore
    const other = CourseId.make("other")
    yield* store.createSharedCourse(newCourse)
    yield* store.createSharedCourse({ ...newCourse, courseId: other, owner: bob })
    const first = yield* store.addSource(newSource())
    expect(first).toMatchObject({ reused: false, source: { status: "ready", title: "Dialogue" } })
    const pieces = "SELECT count(*) AS n FROM chunks"
    const before = yield* query(pieces)
    // The same words, saved by another editor.
    const again = yield* store.addSource(newSource({ text: `\uFEFF${newSource().text}\r\n` }))
    expect(again).toEqual({ ...first, reused: true })
    const elsewhere = yield* store.addSource(newSource({ courseId: other, owner: bob, title: "My copy" }))
    expect(elsewhere).toMatchObject({ reused: true, source: { status: "ready", title: "My copy" } })
    expect(elsewhere.source.sourceId).not.toBe(first.source.sourceId)
    expect(yield* query(pieces)).toEqual(before)
    expect(yield* query("SELECT count(*) AS n, count(DISTINCT sha256) AS texts FROM sources")).toEqual([
      { n: 2, texts: 1 }
    ])
    // It is read through whichever course has it, and goes on being there when the first is gone.
    yield* query(`DELETE FROM courses WHERE course_id = '${courseId}'`)
    const { sourceId } = elsewhere.source
    const passage = yield* store.getPassage({ courseId: other, viewer: bob, sourceId, from: "80b", to: "80b" })
    expect(passage.units).toEqual([{ ref: "80b", text: "Courage is a part of it.", original: null }])
  })

  test("keeps a text it can't split as failed, and takes it when it is sent right", function* () {
    const store = yield* CourseStore
    yield* store.createSharedCourse(newCourse)
    const unmarked = newSource({ text: "Virtue is knowledge." })
    const error = yield* Effect.flip(store.addSource(unmarked))
    expect(error).toMatchObject({ _tag: "SourceUnreadable", field: "text", scheme: "stephanus" })
    expect((yield* store.listSources(asAda)).map(({ status }) => status)).toEqual(["failed"])
    // Nobody but the owner hears of it.
    yield* store.publishCourse(publishing())
    expect(yield* store.listSources(asBob)).toEqual([])
    const marked = yield* store.addSource({ ...unmarked, referenceScheme: "heading" })
    expect(marked).toMatchObject({ reused: false, source: { status: "ready" } })
    const originalText = "ἀρετή"
    const noGreek = yield* Effect.flip(store.addSource(newSource({ includeOriginal: true, originalText })))
    expect(noGreek).toMatchObject({ _tag: "SourceUnreadable", field: "originalText" })
    expect(yield* Effect.flip(store.addSource(newSource({ owner: bob })))).toMatchObject({ _tag: "NotCourseOwner" })
  })

  test("shares a source from the publish after it was added", function* () {
    const store = yield* CourseStore
    yield* store.createSharedCourse(newCourse)
    yield* store.publishCourse(publishing())
    yield* later
    const { source } = yield* store.addSource(newSource())
    const passage = { sourceId: source.sourceId, from: "80a", to: "80a" }
    expect(yield* store.listSources(asAda)).toEqual([source])
    expect(yield* store.listSources(asBob)).toEqual([])
    expect(yield* Effect.flip(store.getPassage({ ...asBob, ...passage }))).toMatchObject({ _tag: "UnknownSource" })
    yield* later
    expect((yield* store.publishCourse(publishing({ summary: "With a text." }))).version).toBe(2)
    expect(yield* store.listSources(asBob)).toEqual([source])
    expect((yield* store.getPassage({ ...asBob, ...passage })).units).toHaveLength(1)
    expect((yield* store.listPublicCourses({ query: "", limit: 1 })).courses[0]?.sources).toBe(1)
  })

  test("reads a range of references with the original beside it", function* () {
    const store = yield* CourseStore
    yield* store.createSharedCourse(newCourse)
    const text = "[1094a1] one [5] two [10] three [1094b] four [5] five [1095a] six"
    const bekker = { text, referenceScheme: "bekker", includeOriginal: true, originalText: "[1094a5] δύο" } as const
    const { sourceId } = (yield* store.addSource(newSource(bekker))).source
    const read = (from: string, to = from) =>
      Effect.map(store.getPassage({ ...asAda, sourceId, from, to }), ({ units }) => units.map(({ ref }) => ref))
    expect(yield* read("1094a1", "1094a10")).toEqual(["1094a1", "1094a5", "1094a10"])
    expect(yield* read("1094b")).toEqual(["1094b", "1094b5"])
    expect(yield* read("1094")).toEqual(["1094a1", "1094a5", "1094a10", "1094b", "1094b5"])
    expect(yield* read("1094a10", "1095")).toEqual(["1094a10", "1094b", "1094b5", "1095a"])
    for (const [from, to] of [["1094a2"], ["109"], ["1094a1", "1096a"], ["1094b", "1094a1"]] as const) {
      const error = yield* Effect.flip(read(from, to))
      expect(error, `${from}-${to ?? ""}`).toMatchObject({ _tag: "UnknownPassage" })
    }
    const { units } = yield* store.getPassage({ ...asAda, sourceId, from: "1094a5", to: "1094a5" })
    expect(units).toEqual([{ ref: "1094a5", text: "two", original: "δύο" }])
  })
})

describe("the Meno, end to end", () => {
  test("is ingested, checked, published, copied and found again", function* () {
    const store = yield* CourseStore
    const { course, source } = yield* seedMeno(ada)
    const seen = { courseId: MENO_COURSE.courseId, viewer: bob }
    expect(course).toMatchObject({ version: 1, visibility: "public", mine: true })
    expect(DateTime.isDateTime(course.publishedAt)).toBe(true)
    expect(yield* store.listSources(seen)).toEqual([source])
    const { units } = yield* store.getPassage({ ...seen, sourceId: source.sourceId, from: "80d", to: "82e" })
    expect(units).toHaveLength(12)
    const copy = yield* store.copyCourse(seen)
    expect(copy).toMatchObject({ version: 1, title: "Plato's Meno" })
    expect(copy.skills).toHaveLength(5)

    const beats = yield* store.findBeats({ ...seen, ref: "Meno 80e" })
    expect(beats).toMatchObject([{ skillId: "menos-paradox", refs: ["Meno 80d", "Meno 80e"], pinned: true }])
    expect(yield* store.findBeats({ ...seen, ref: "Meno 81a" })).toEqual([])
    expect(yield* store.findBeats({ ...seen, skillId: SkillId.make("recollection") })).toEqual([])

    const again = yield* seedMeno(ada)
    expect(again).toEqual({ course, source })
    expect(yield* store.findBeats(seen)).toEqual(beats)
    expect(yield* Effect.flip(seedMeno(LearnerId.make("lrn_eve")))).toMatchObject({ _tag: "NotCourseOwner" })
  })
})
