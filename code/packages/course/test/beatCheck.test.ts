import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { BeatCheck, CitationRejected } from "../src/index.ts"
import { MENO_BEAT, MENO_COURSE, seedMeno } from "../src/seeds/meno.ts"
import { ada, bob, catalogue, courseId, newCourse, newSource } from "./support.ts"

const meno = MENO_COURSE.courseId
const check = (text: string, viewer = bob, of = meno) =>
  BeatCheck.use((beats) => beats.check({ courseId: of, viewer, text }))

/** What a beat is refused for, as `kind: what it wrote`. Nothing when it passes. */
const refusal = (text: string) =>
  check(text).pipe(
    Effect.as<ReadonlyArray<string>>([]),
    Effect.catchTag("CitationRejected", ({ problems }) =>
      Effect.succeed(problems.map(({ kind, written }) => `${kind}: ${written}`))
    )
  )

describe("BeatCheck", () => {
  it.effect("passes a real citation with an exact quotation", () =>
    Effect.gen(function* () {
      yield* seedMeno(ada)
      expect(yield* check("He admits it: “And now I know not what virtue is” [[Meno 80d]].")).toEqual(["Meno 80d"])
      expect(yield* check(MENO_BEAT.text)).toEqual(["Meno 80d", "Meno 80e"])
      expect(yield* check("Look at [[Meno 82b-82c]], then [[meno 82B–c]] again.")).toEqual(["Meno 82b-82c"])
      expect(yield* check("A question of your own, with nothing cited.")).toEqual([])
    }).pipe(Effect.provide(catalogue()))
  )

  it.effect("rejects a reference that isn't in the text", () =>
    Effect.gen(function* () {
      yield* seedMeno(ada)
      const error = yield* Effect.flip(check("As Socrates says [[Meno 99z]] and [[Meno 99a]] and [[Phaedo 72e]]."))
      expect(error).toBeInstanceOf(CitationRejected)
      expect(error.message).toMatch(/There is no 99a in "Meno"\. No text in this course is called "Phaedo"\..*Fix:/)
      expect(yield* refusal("[[Meno 99z]] [[Meno 99a]] [[Phaedo 72e]]")).toEqual([
        "malformed: [[Meno 99z]]",
        "unknown-passage: [[Meno 99a]]",
        "unknown-work: [[Phaedo 72e]]"
      ])
      // The end of a range has to be there too, and come after its start.
      expect(yield* refusal("[[Meno 82b-86c]]")).toEqual(["unknown-passage: [[Meno 82b-86c]]"])
      expect(yield* refusal("[[Meno 82c-82b]]")).toEqual(["unknown-passage: [[Meno 82c-82b]]"])
      expect(yield* refusal("[[Meno]] and [[]] and [[Meno 80d")).toEqual([
        "malformed: [[Meno]]",
        "malformed: [[]]",
        "malformed: [[Meno 80d"
      ])
    }).pipe(Effect.provide(catalogue()))
  )

  it.effect("rejects words the passage doesn't have, however likely they sound", () =>
    Effect.gen(function* () {
      yield* seedMeno(ada)
      const made = "All learning is remembering what the soul forgot at birth"
      expect(yield* refusal(`Socrates: “${made}” [[Meno 81d]]`)).toEqual([`misquoted: ${made}`])
      const error = yield* Effect.flip(check(`Socrates: “${made}” [[Meno 81d]]`))
      expect(error.message).toContain(`"${made}" isn't in Meno 81d.`)
      // One word changed, one left out, and one half of a word.
      expect(yield* refusal("“now I know not what justice is” [[Meno 80d]]")).toHaveLength(1)
      expect(yield* refusal("“now I know what virtue is” [[Meno 80d]]")).toHaveLength(1)
      expect(yield* refusal("“ow I know not what virtue i” [[Meno 80d]]")).toHaveLength(1)
      // Real words, from somewhere else.
      expect(yield* refusal("“is not the argument sound?” [[Meno 80d]]")).toHaveLength(1)
    }).pipe(Effect.provide(catalogue()))
  )

  it.effect("forgives capitals, spacing, dashes and kinds of quotation marks", () =>
    Effect.gen(function* () {
      yield* seedMeno(ada)
      for (const quoted of [
        '"AND NOW, I know  not\nwhat virtue is!"',
        "«and now I know not what virtue is»",
        "‘and now I know not what virtue is’",
        "'and now I know not what virtue is'",
        "> And now I know not what virtue is.\n> — Socrates",
        "“[[Meno 80d]] and now I know not what virtue is”"
      ]) {
        expect(yield* refusal(`${quoted} [[Meno 80d]]`), quoted).toEqual([])
      }
      expect(yield* refusal("“they say—mark, now, and see whether” [[Meno 81b]]")).toEqual([])
      expect(yield* refusal("The boy's answers, and the slaves' questions [[Meno 82b]]")).toEqual([])
    }).pipe(Effect.provide(catalogue()))
  )

  it.effect("takes a quotation across units only when the citation covers them", () =>
    Effect.gen(function* () {
      yield* seedMeno(ada)
      const across = "from beneath into the light of the sun above, and these are they who become noble kings"
      expect(yield* refusal(`“${across}” [[Meno 81b-81c]]`)).toEqual([])
      expect(yield* refusal(`“${across}” [[Meno 81]]`)).toEqual([])
      expect(yield* refusal(`“${across}” [[Meno 81b]]`)).toEqual([`misquoted: ${across}`])
    }).pipe(Effect.provide(catalogue()))
  )

  it.effect("lets … leave words out, but not stitch new sentences from single ones", () =>
    Effect.gen(function* () {
      yield* seedMeno(ada)
      expect(yield* refusal("“a man cannot enquire … about that which he does not know” [[Meno 80e]]")).toEqual([])
      expect(yield* refusal("“about that which he does not know … a man cannot enquire” [[Meno 80e]]")).toHaveLength(1)
      expect(yield* refusal("“a man … knows … the very subject” [[Meno 80e]]")).toHaveLength(1)
    }).pipe(Effect.provide(catalogue()))
  )

  it.effect("holds a quotation to the citations beside it, or the nearest when its paragraph has none", () =>
    Effect.gen(function* () {
      yield* seedMeno(ada)
      const beside = "“what virtue is” [[Meno 80d]], then “the soul of man is immortal” [[Meno 81b]]"
      expect(yield* refusal(beside)).toEqual([])
      const apart = "> The unexamined life is not worth living.\n\n[[Meno 80d]]"
      expect(yield* refusal(apart)).toEqual(["misquoted: The unexamined life is not worth living."])
      expect(yield* refusal("Call that “the paradox”.\n\nNow read [[Meno 80e]].")).toEqual([])
    }).pipe(Effect.provide(catalogue()))
  )

  it.effect("checks the original language too, and any source with the cited title", () =>
    Effect.gen(function* () {
      const store = yield* CourseStore
      yield* store.createSharedCourse(newCourse)
      const greek = "[80d] καὶ νῦν περὶ ἀρετῆς ὃ ἔστιν ἐγὼ μὲν οὐκ οἶδα"
      const meant = { title: "Meno", includeOriginal: true, originalText: greek }
      yield* store.addSource(newSource({ ...meant, text: "[80d] And now I know not what virtue is." }))
      yield* store.addSource(newSource({ title: "Meno", text: "[80d] So now, for my part, I have no idea." }))
      expect(yield* check("“περὶ ἀρετῆς ὃ ἔστιν” [[Meno 80d]]", ada, courseId)).toEqual(["Meno 80d"])
      expect(yield* check("“for my part, I have no idea” [[Meno 80d]]", ada, courseId)).toEqual(["Meno 80d"])
      // Nobody else can cite a course they can't see.
      expect(yield* Effect.flip(check("[[Meno 80d]]", bob, courseId))).toMatchObject({ _tag: "UnknownCourse" })
    }).pipe(Effect.provide(catalogue()))
  )
})
