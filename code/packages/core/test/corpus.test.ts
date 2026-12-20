import { describe, expect, it } from "@effect/vitest"
import { Context, DateTime, Duration, Effect, Layer, Option, Schema } from "effect"
import { McpProtocol, McpSchema, McpServer, McpTest } from "effect/ai"
import { Digest } from "effect/crypto"
import { TestClock } from "effect/testing"
import { type Scope, toToolkit } from "@tutor/capability"
import { CourseId, CourseVersion, LearnerId, SkillId } from "@tutor/domain"
import { findCourse, OwnerCounts, Refused } from "../src/capabilities/catalogue.ts"
import { CorpusCapabilities, corpusHttpContracts, corpusToolContracts, passageFor } from "../src/capabilities/corpus.ts"
import { createCourse, LearnerStore } from "../src/index.ts"
import {
  CorpusSearch,
  holdsRef,
  isShared,
  parseRefRange,
  rangeText,
  searchWords,
  snippetOf,
  unitsIn
} from "../src/ports/CorpusSearch.ts"
import { CourseStore, decidePublish, weekOf } from "../src/ports/CourseStore.ts"
import { gateVisibility, SurfaceMiddleware } from "../src/surface.ts"
import { DATA_NOTE } from "../src/views.ts"
import { course, newCourse, principal, requestServices, uuid } from "./world.ts"

const [ada, bob] = [LearnerId.make("ln_ada"), LearnerId.make("ln_bob")]
const everyScope: ReadonlyArray<Scope> = ["tutor:read", "tutor:write", "tutor:manage"]

const CatalogueMemory = CourseStore.inMemory.pipe(
  Layer.provideMerge(CorpusSearch.inMemory),
  Layer.provideMerge(Digest.layerWebCrypto)
)

/** An MCP client on the catalogue's tools. Everyone who connects shares one catalogue, and has their own courses. */
const connect = (learnerId: LearnerId, scopes = everyScope) =>
  Effect.gen(function* () {
    const services = yield* Layer.build(requestServices(principal(scopes, { learnerId })))
    const PerRequest = McpServer.middleware<{ provides: Layer.Success<ReturnType<typeof requestServices>> }>()(
      (effect) => Effect.provideContext(effect, services)
    )
    const { layer, toolkit } = toToolkit(corpusToolContracts)
    const catalogue = yield* Effect.context<CourseStore | CorpusSearch | Digest.Digest>()
    const client = yield* McpTest.makeClient(
      McpServer.toolkit(toolkit).pipe(
        Layer.provide(gateVisibility(corpusToolContracts).combine(SurfaceMiddleware).layer),
        Layer.provide(layer),
        Layer.provide(CorpusCapabilities),
        Layer.provide(Layer.succeedContext(catalogue)),
        Layer.provide(PerRequest.layer)
      ),
      {
        protocols: [McpProtocol.v2026_07_28],
        clientInfo: { name: "test-client", version: "1.2.3" },
        clientCapabilities: new McpSchema.ClientCapabilities({})
      }
    )
    const call = (name: string, args: Record<string, unknown> = {}) =>
      Effect.map(client.callTool({ name, arguments: args }), ({ content, isError, structuredContent }) => {
        const [first] = content
        return {
          isError: isError === true,
          data: structuredContent as any,
          text: first?.type === "text" ? first.text : ""
        }
      })
    return { call, client, courses: Context.get(services, LearnerStore) }
  })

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
describe("references", () => {
  it("reads one place, a range, and a range that leaves out what it shares", () => {
    const read = (text: string) => Option.getOrNull(Option.map(parseRefRange(text), ({ from, to }) => `${from} ${to}`))
    expect(read("80d")).toBe("80d 80d")
    expect(read(" 80D - 82b ")).toBe("80d 82b")
    expect(read("82b–c")).toBe("82b 82c")
    expect(read("1094a1-16")).toBe("1094a1 1094a16")
    expect(read("1094a1-1094b5")).toBe("1094a1 1094b5")
    expect(read("sec-1.2-4")).toBe("sec-1.2 sec-1.4")
    expect(read("80-82")).toBe("80 82")
    for (const wrong of ["", "virtue", "80f", "80d-", "sec-", "80d 82b", "[80d]"]) expect(read(wrong), wrong).toBeNull()
    expect([rangeText({ from: "80d", to: "80d" }), rangeText({ from: "80d", to: "82b" })]).toEqual(["80d", "80d-82b"])
  })

  it("takes a page, a column or a section for everything under it, and nothing beside it", () => {
    expect(holdsRef("80", "80d")).toBe(true)
    expect(holdsRef("1094a", "1094a15")).toBe(true)
    expect(holdsRef("sec-1", "sec-1.2")).toBe(true)
    expect(holdsRef("8", "80d")).toBe(false)
    expect(holdsRef("sec-1", "sec-12.1")).toBe(false)
    expect(holdsRef("1094a1", "1094a15")).toBe(false)
    const units = ["80d", "80e", "81a"].map((ref) => ({ ref }))
    expect(unitsIn(units, { from: "80", to: "81" })).toHaveLength(3)
    expect(unitsIn(units, { from: "80e", to: "82a" })).toEqual([])
    expect(unitsIn(units, { from: "81a", to: "80d" })).toEqual([])
  })
})

describe("searching", () => {
  it("looks up the telling words of a question, or all of them when none tell", () => {
    expect(searchWords("What is Meno's paradox?")).toEqual(["meno", "paradox"])
    expect(searchWords("who is he")).toEqual(["who", "is", "he"])
    expect(searchWords("τί ἐστιν ἀρετή;")).toEqual(["τί", "ἐστιν", "ἀρετή"])
    expect(searchWords("?!")).toEqual([])
  })

  it("cuts a snippet around the word, between words", () => {
    const text = `${"before ".repeat(60)}the sluggard ${"after ".repeat(60)}`
    const snippet = snippetOf(text, ["sluggard"])
    expect(snippet).toMatch(/^… before .*the sluggard after.* after …$/)
    expect(snippet.length).toBeLessThan(260)
    expect(snippetOf("Short.", ["none"])).toBe("Short.")
  })
})

describe("publishing", () => {
  const now = DateTime.makeUnsafe(1_000)
  const skills = [{ id: SkillId.make("one"), name: "One", prerequisites: [] }]
  const draft = { version: CourseVersion.make(1), title: "Logic", skills, summary: "", publishedAt: null }
  const input = { courseId: course, owner: ada, visibility: "public", rightsConfirmed: true, summary: "New." } as const
  const decide = (latest: Parameters<typeof decidePublish>[0], over = {}, sourcesAdded = false) =>
    decidePublish(latest, { ...input, ...over }, { now, sourcesAdded })

  it("shares a draft as it stands, and makes a version only of a change", () => {
    const first = { ...draft, summary: "New.", publishedAt: now }
    expect(decide(draft)).toMatchObject({ _tag: "Success", success: first })
    expect(decide(first)).toMatchObject({ success: { version: 1 } })
    expect(decide(first, { title: "Logic II" })).toMatchObject({ success: { version: 2, title: "Logic II" } })
    expect(decide(first, {}, true)).toMatchObject({ success: { version: 2 } })
    expect(decide(draft, { visibility: "private" })).toMatchObject({ success: { publishedAt: null } })
  })

  it("needs the owner's word before it goes public, and a map that holds together", () => {
    expect(decide(draft, { rightsConfirmed: false })).toMatchObject({ failure: { _tag: "RightsNotConfirmed" } })
    expect(decide(draft, { rightsConfirmed: false, visibility: "link" })).toMatchObject({ _tag: "Success" })
    const loop = [{ ...skills[0]!, prerequisites: [SkillId.make("one")] }]
    expect(decide(draft, { skills: loop })).toMatchObject({ failure: { _tag: "InvalidSkillMap" } })
  })

  it("shares only ready sources, from the publish after they were added", () => {
    const source = { status: "ready", createdAt: now } as const
    expect(isShared(source, now)).toBe(true)
    expect(isShared(source, null)).toBe(false)
    expect(isShared(source, DateTime.makeUnsafe(999))).toBe(false)
    expect(isShared({ ...source, status: "failed" }, now)).toBe(false)
  })

  it("starts a week on Monday, UTC", () => {
    const at = (iso: string) => weekOf(DateTime.makeUnsafe(iso))
    expect(at("2026-12-20T23:59:59Z")).toBe(at("2026-12-14T00:00:00Z"))
    expect(at("2026-12-21T00:00:00Z")).toBe(at("2026-12-20T23:59:59Z") + 1)
  })
})

describe("contracts", () => {
  it("cover the catalogue with the right scopes, and warn wherever someone's text comes back", () => {
    const scopes = Object.fromEntries(corpusToolContracts.map(({ contractName, spec }) => [contractName, spec.scope]))
    expect(scopes).toEqual({
      browse_courses: "tutor:read",
      copy_course: "tutor:write",
      search_corpus: "tutor:read",
      get_passage: "tutor:read",
      find_beats: "tutor:read",
      add_source: "tutor:write",
      publish_course: "tutor:manage",
      get_course_counts: "tutor:read",
      report_course: "tutor:write"
    })
    // These two answer with numbers and a fixed word.
    const quiet = corpusToolContracts.filter(({ spec }) => !spec.description.includes(DATA_NOTE))
    expect(quiet.map(({ contractName }) => contractName)).toEqual(["get_course_counts", "report_course"])
    const names = new Set(corpusToolContracts.map(({ contractName }) => contractName))
    expect(corpusHttpContracts.every(({ contractName }) => names.has(contractName))).toBe(true)
  })

  it("have nowhere to put a learner in an owner's counts", () => {
    expect(Object.keys(OwnerCounts.fields)).toEqual(["enrolled", "activeThisWeek", "finished"])
    const decode = Schema.decodeUnknownOption(OwnerCounts)
    expect(Option.isNone(decode({ enrolled: ["ln_bob"], activeThisWeek: 0, finished: 0 }))).toBe(true)
  })

  it("declare a status for every refusal of their own", () => {
    const statuses = Object.values(Refused).map((schema) => Schema.resolveAnnotationsKey(schema)?.httpApiStatus)
    expect(statuses).toEqual([404, 404, 403, 422, 422])
  })
})

describe("the catalogue's tools", () => {
  it.effect("show a caller only what their scopes cover", () =>
    Effect.gen(function* () {
      const { client } = yield* connect(ada, ["tutor:read"])
      const { tools } = yield* client.listTools()
      expect(tools.map(({ name }) => name).toSorted()).toEqual([
        "browse_courses",
        "find_beats",
        "get_course_counts",
        "get_passage",
        "search_corpus"
      ])
    }).pipe(Effect.provide(CatalogueMemory))
  )

  it.effect("take a course from its first text to a stranger's copy of it", () =>
    Effect.gen(function* () {
      const { owner, shared } = yield* shareLogic
      expect(shared).toMatch(/^logic-[0-9a-f]{12}$/)
      const reader = yield* connect(bob)
      const listed = yield* reader.call("browse_courses", { query: "logic" })
      expect(listed.data.courses).toMatchObject([
        { courseId: shared, title: "Logic", version: 1, skills: 2, sources: 1 }
      ])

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
    }).pipe(Effect.provide(CatalogueMemory))
  )

  it.effect("search a course's texts, and read what they found word for word", () =>
    Effect.gen(function* () {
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
    }).pipe(Effect.provide(CatalogueMemory))
  )

  it.effect("read a long passage on from where the last answer stopped", () =>
    Effect.gen(function* () {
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
    }).pipe(Effect.provide(CatalogueMemory))
  )

  it.effect("go public only with the learner's word, and say what to do without it", () =>
    Effect.gen(function* () {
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
    }).pipe(Effect.provide(CatalogueMemory))
  )

  it.effect("leave a copy alone when the owner changes the course", () =>
    Effect.gen(function* () {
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
    }).pipe(Effect.provide(CatalogueMemory))
  )

  it.effect("find saved beats, the pinned one first, by skill or by citation", () =>
    Effect.gen(function* () {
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
    }).pipe(Effect.provide(CatalogueMemory))
  )

  it.effect("keep a private course unknown, and take a report of one anyone can see", () =>
    Effect.gen(function* () {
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
    }).pipe(Effect.provide(CatalogueMemory))
  )
})
