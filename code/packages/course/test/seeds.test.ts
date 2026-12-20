import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { type SkillSeed, validateSkillMap } from "@tutor/domain"
import { CorpusSearch } from "@tutor/core/ports/CorpusSearch"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { agentLayer, checkDiagram, type DiagramSource } from "@tutor/diagram"
import { BeatCheck } from "../src/index.ts"
import { comparable, paragraphsIn, quotationsIn } from "../src/citations.ts"
import { LIBRARY_OWNER, seedStarterCatalogue, type SeedOptions } from "../src/seeds/catalogueSeed.ts"
import { ethics } from "../src/seeds/library/ethics.ts"
import { euclid } from "../src/seeds/library/euclid.ts"
import { STARTER_LIBRARY } from "../src/seeds/library/index.ts"
import type { StarterCourse } from "../src/seeds/library/types.ts"
import { checkedWords, decodeDraft, draftOf } from "../src/studio/beatPayload.ts"
import { catalogue } from "./support.ts"

const drawn = (source: DiagramSource) => checkDiagram(source).pipe(Effect.provide(agentLayer()))
const seed = (options: SeedOptions = {}) =>
  Effect.gen(function* () {
    const [store, search] = [yield* CourseStore, yield* CorpusSearch]
    return yield* seedStarterCatalogue(store, search, { checkDiagram: drawn, ...options })
  })

/** Kahn's algorithm: the skills in an order where each comes after its prerequisites, or the ones left in a cycle. */
const unordered = (skills: ReadonlyArray<SkillSeed>): ReadonlyArray<string> => {
  const waiting = new Map(skills.map(({ id, prerequisites }) => [id as string, new Set<string>(prerequisites)]))
  let progressed = true
  while (progressed) {
    progressed = false
    for (const [id, needs] of waiting) {
      if ([...needs].every((need) => !waiting.has(need))) {
        waiting.delete(id)
        progressed = true
      }
    }
  }
  return [...waiting.keys()]
}

const everyBeat = STARTER_LIBRARY.flatMap((course) => course.beats.map((beat) => ({ course, beat })))

describe("the starter library", () => {
  it("has its courses each on a clean acyclic skill map", () => {
    expect(STARTER_LIBRARY.length).toBe(6)
    for (const { courseId, skills } of STARTER_LIBRARY) {
      expect(validateSkillMap(skills), courseId).toEqual([])
      expect(unordered(skills), courseId).toEqual([])
      expect(skills.length, courseId).toBeGreaterThanOrEqual(5)
    }
    expect(new Set(STARTER_LIBRARY.map(({ courseId }) => courseId)).size).toBe(STARTER_LIBRARY.length)
  })

  it("puts every beat and drawing on a skill of its own course, and has a beat for most skills", () => {
    for (const { beats, courseId, diagrams, skills } of STARTER_LIBRARY) {
      const ids = new Set<string>(skills.map(({ id }) => id))
      for (const { skillId, title } of [...beats, ...diagrams])
        expect(ids.has(skillId), `${courseId}: ${title}`).toBe(true)
      expect(new Set(beats.map(({ skillId }) => skillId)).size, courseId).toBeGreaterThanOrEqual(skills.length - 2)
      expect(new Set(diagrams.map(({ id }) => id)).size, courseId).toBe(diagrams.length)
    }
  })

  it.effect("writes beats the stage can play, citing every sentence that quotes", () =>
    Effect.gen(function* () {
      for (const { beat, course } of everyBeat) {
        yield* decodeDraft(draftOf(beat)).pipe(
          Effect.mapError((error) => `${course.courseId} "${beat.title}": ${error.message}`)
        )
        const words = checkedWords(beat)
        const quoted = paragraphsIn(words).flatMap(quotationsIn)
        expect(quoted.length, beat.title).toBeGreaterThan(0)
        for (const { cite, text } of beat.says) {
          const quotes = quotationsIn({ text, at: 0 })
          if (quotes.length > 0) expect(cite, `${beat.title}: ${text}`).toBeDefined()
        }
      }
    })
  )

  it.effect("draws every diagram with no errors", () =>
    Effect.gen(function* () {
      const sources = STARTER_LIBRARY.flatMap(({ courseId, diagrams }) => diagrams.map((one) => ({ courseId, ...one })))
      for (const { courseId, id, source } of sources) {
        const { ok, problems } = yield* drawn(source)
        expect(
          problems.filter(({ severity }) => severity === "error"),
          `${courseId} ${id}`
        ).toEqual([])
        expect(ok, `${courseId} ${id}`).toBe(true)
      }
      expect(sources.length).toBeGreaterThanOrEqual(3 * STARTER_LIBRARY.length)
    })
  )
})

describe("seedStarterCatalogue", () => {
  it.effect("publishes every course, and every beat passes BeatCheck with exact quotations", () =>
    Effect.gen(function* () {
      const report = yield* seed()
      expect(report.unchanged).toBe(false)
      const store = yield* CourseStore
      const { courses } = yield* store.listPublicCourses({ query: "", limit: 50 })
      expect(courses.map(({ courseId }) => courseId).toSorted()).toEqual(
        STARTER_LIBRARY.map(({ courseId }) => courseId).toSorted()
      )
      const check = yield* BeatCheck
      for (const { beat, course } of everyBeat) {
        // Anyone may check it now: the course is public, so `viewer: null` sees what a visitor sees.
        const refs = yield* check.check({ courseId: course.courseId, viewer: null, text: checkedWords(beat) })
        expect(refs.length, beat.title).toBeGreaterThan(0)
      }
      for (const { beats, courseId } of STARTER_LIBRARY) {
        expect((yield* store.findBeats({ courseId, viewer: null })).length, courseId).toBe(beats.length)
      }
    }).pipe(Effect.provide(catalogue()))
  )

  it.effect("shows each Passage scene's units word for word from the text", () =>
    Effect.gen(function* () {
      yield* seed()
      const store = yield* CourseStore
      for (const { beat, course } of everyBeat) {
        if (beat.scene._tag !== "Passage") continue
        const [source] = (yield* store.listSources({ courseId: course.courseId, viewer: null })).filter(
          ({ title }) => title === (beat.scene._tag === "Passage" ? beat.scene.source : "")
        )
        expect(source, beat.title).toBeDefined()
        if (source === undefined) continue
        const { sourceId } = source
        for (const { ref, text } of beat.scene.units) {
          const passage = yield* store.getPassage({
            courseId: course.courseId,
            viewer: null,
            sourceId,
            from: ref,
            to: ref
          })
          const whole = passage.units.map((unit) => unit.text).join(" ")
          expect(` ${comparable(whole)} `, `${beat.title} ${ref}`).toContain(` ${comparable(text)} `)
        }
      }
    }).pipe(Effect.provide(catalogue()))
  )

  it.effect("indexes every text, so a search finds each source's own words", () =>
    Effect.gen(function* () {
      const { courses } = yield* seed()
      const search = yield* CorpusSearch
      const probes: Record<string, string> = {
        "plato-meno-70-86": "all enquiry and all learning is but recollection",
        "plato-republic-cave": "the shadows of the images",
        "euclid-elements-1": "square on the side subtending the right angle",
        "aristotle-ethics-1": "one swallow does not make a summer",
        "programs-and-processes": "linear iterative process state variables",
        "federalist-10-51": "ambition must be made to counteract ambition"
      }
      for (const { courseId } of courses) {
        const query = probes[courseId]
        if (query === undefined) continue
        expect((yield* search.search({ courseId, query, limit: 3 })).length, courseId).toBeGreaterThan(0)
      }
    }).pipe(Effect.provide(catalogue()))
  )

  it.effect("changes nothing when run again", () =>
    Effect.gen(function* () {
      const first = yield* seed()
      const second = yield* seed()
      expect(second.unchanged).toBe(true)
      expect(second.courses.map(({ version }) => version)).toEqual(first.courses.map(({ version }) => version))
      expect(
        second.courses.every(({ beatsAdded, sources }) => beatsAdded === 0 && sources.every(({ reused }) => reused))
      ).toBe(true)
      const store = yield* CourseStore
      for (const { beats, courseId } of STARTER_LIBRARY) {
        expect((yield* store.findBeats({ courseId, viewer: LIBRARY_OWNER })).length, courseId).toBe(beats.length)
        expect((yield* store.listSources({ courseId, viewer: null })).length, courseId).toBeGreaterThan(0)
        expect((yield* store.listCourseVersions({ courseId, viewer: null })).length, courseId).toBe(1)
      }
    }).pipe(Effect.provide(catalogue()))
  )

  it.effect(
    "refuses a course whose beat misquotes its text, or whose drawing has errors, and publishes none of it",
    () =>
      Effect.gen(function* () {
        const [first] = euclid.beats
        expect(first).toBeDefined()
        if (first === undefined) return
        const misquoted: StarterCourse = {
          ...euclid,
          beats: [
            {
              ...first,
              says: [{ text: "Euclid says “A point is that which has many parts.”", cite: "Elements sec-1.1" }]
            }
          ]
        }
        const refused = yield* Effect.flip(seed({ library: [misquoted] }))
        expect(refused._tag).toBe("StarterRejected")
        expect(refused.message).toMatch(/isn't in Elements sec-1\.1/)
        const badDrawing: StarterCourse = {
          ...ethics,
          diagrams: [
            {
              id: "broken",
              skillId: ethics.skills[0]?.id ?? first.skillId,
              title: "Broken",
              source: { _tag: "Mermaid", text: "flowchart TD\n  A -->" }
            }
          ]
        }
        const drawing = yield* Effect.flip(seed({ library: [badDrawing] }))
        expect(drawing.problems.join(" ")).toMatch(/Diagram broken/)
        const store = yield* CourseStore
        expect((yield* store.listPublicCourses({ query: "", limit: 50 })).courses).toEqual([])
      }).pipe(Effect.provide(catalogue()))
  )
})
