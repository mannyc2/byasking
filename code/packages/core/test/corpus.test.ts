import { describe, expect, it } from "@effect/vitest"
import { DateTime, Option, Schema } from "effect"
import { CourseVersion, LearnerId, SkillId } from "@tutor/domain"
import { OwnerCounts, Refused } from "../src/capabilities/catalogue.ts"
import { corpusToolContracts } from "../src/capabilities/corpus.ts"
import {
  holdsRef,
  isShared,
  parseRefRange,
  rangeText,
  searchWords,
  snippetOf,
  unitsIn
} from "../src/ports/CorpusSearch.ts"
import { decidePublish, weekOf } from "../src/ports/courseRules.ts"
import { DATA_NOTE } from "../src/views.ts"
import { course } from "./world.ts"

const ada = LearnerId.make("ln_ada")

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
  })

  it("have nowhere to put a learner in an owner's counts", () => {
    expect(Object.keys(OwnerCounts.fields)).toEqual(["enrolled", "activeThisWeek", "finished"])
    const decode = Schema.decodeUnknownOption(OwnerCounts)
    expect(Option.isNone(decode({ enrolled: ["ln_bob"], activeThisWeek: 0, finished: 0 }))).toBe(true)
  })

  it("declare a status for every refusal of their own", () => {
    const statuses = Object.values(Refused).map((schema) => Schema.resolveAnnotationsKey(schema)?.httpApiStatus)
    expect(statuses).toEqual([404, 404, 403, 422, 422, 422])
  })
})
