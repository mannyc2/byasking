import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { euclidAsHeadingText, euclidLabel, splitEuclid } from "@tutor/core/corpus/euclid"
import { markdownAsHeadingText, splitMarkdown } from "@tutor/core/corpus/markdown"
import { markingOf, splitMarked, storedText } from "@tutor/core/corpus/markings"
import { splitSource } from "../src/splitters.ts"
import { EUCLID_BOOK_I } from "../src/seeds/texts/euclidText.ts"
import { PROGRAMS_AND_PROCESSES } from "../src/seeds/texts/programsText.ts"
import { ada, catalogue, courseId, newCourse, newSource } from "./support.ts"
import { testOver } from "../../domain/test/effectTest.ts"

const BOOK_I_START = `BOOK I.
DEFINITIONS.
[Def. I.1] A point is that which has no part.
[Def. I.2] A line is breadthless length.
POSTULATES.
[Post. 1] Let the following be postulated: To draw a straight line from any point to any point.
[C.N. 1] Things which are equal to the same thing are also equal to one another.
Proposition 1.
On a given finite straight line to construct an equilateral triangle.
With centre A and distance AB let the circle BCD be described; [Post. 3] again, with centre B.
[Prop. I.47] In right-angled triangles the square on the side subtending the right angle is equal to the squares.`

const test = testOver(catalogue())

describe("Euclid's numbering", () => {
  it("reads definitions, postulates, common notions and propositions in any of their usual forms", () => {
    const { problems, units } = splitEuclid(BOOK_I_START)
    expect(units.map(({ label, ref }) => `${label} ${ref}`)).toEqual([
      "Def. I.1 sec-1.1",
      "Def. I.2 sec-1.2",
      "Post. 1 sec-2.1",
      "C.N. 1 sec-3.1",
      "Prop. I.1 sec-4.1",
      "Prop. I.47 sec-4.47"
    ])
    // A justification in the middle of a line is part of the proof, not a new item.
    expect(units[4]?.text).toContain("[Post. 3] again")
    expect(problems).toEqual([])
    expect(euclidLabel({ book: 1, kind: "cn", number: 5 })).toBe("C.N. 5")
  })

  it("stores Book I so the catalogue's own heading splitter gives back the same references", () => {
    const { units } = splitEuclid(EUCLID_BOOK_I)
    expect(units.length).toBe(81)
    const stored = storedText("euclid", EUCLID_BOOK_I)
    expect(stored.referenceScheme).toBe("heading")
    expect(stored.problems).toEqual([])
    const again = splitSource("heading", stored.text)
    expect(again.map(({ ref }) => ref)).toEqual(units.map(({ ref }) => ref))
    expect(again.find(({ ref }) => ref === "sec-1.1")?.text).toContain("A point is that which has no part.")
  })

  it("says when a numbered item is missing, since every citation after it would be off by one", () => {
    const { units } = splitEuclid(
      "[Def. I.1] A point is that which has no part.\n[Def. I.3] The extremities of a line are points."
    )
    expect(euclidAsHeadingText(units).problems.join(" ")).toMatch(/Def\. I\.3 is item 2 of its section/)
  })
})

describe("Markdown", () => {
  it("keeps a fenced block whole, with its blank lines and headings inside it", () => {
    const md = "# Code\nSome prose.\n\n```scheme\n(define x 1)\n\n# not a heading\n(+ x 1)\n```\n\nAfter."
    const units = splitMarkdown(md)
    expect(units.map(({ code, ref }) => `${ref}${code ? " code" : ""}`)).toEqual(["sec-1.1", "sec-1.2 code", "sec-1.3"])
    expect(units[1]?.text).toContain("# not a heading")
    const stored = splitSource("heading", markdownAsHeadingText(md))
    expect(stored.map(({ ref }) => ref)).toEqual(units.map(({ ref }) => ref))
  })

  it("stores the Programs text with every reference the preview shows", () => {
    const preview = splitMarked("markdown", PROGRAMS_AND_PROCESSES)
    const stored = storedText("markdown", PROGRAMS_AND_PROCESSES)
    expect(splitSource("heading", stored.text).map(({ ref }) => ref)).toEqual(preview.units.map(({ ref }) => ref))
    expect(preview.units.filter(({ code }) => code).length).toBeGreaterThanOrEqual(10)
  })
})

describe("markingOf", () => {
  it("knows a text's numbering by its marks", () => {
    expect(markingOf("[80a] Virtue. [80b] Knowledge.")).toBe("stephanus")
    expect(markingOf("[1094a1] Every art. [1094a9] But where.")).toBe("bekker")
    expect(markingOf(BOOK_I_START)).toBe("euclid")
    expect(markingOf("No marks at all.")).toBeNull()
  })
})

describe("a Euclid text in a course", () => {
  const book = (text: string) => newSource({ title: "Elements", translator: "Heath", ...storedText("euclid", text) })

  test("resolves citations by proposition, and is stored once", function* () {
    const store = yield* CourseStore
    yield* store.createSharedCourse(newCourse)
    const first = yield* store.addSource(book(EUCLID_BOOK_I))
    const again = yield* store.addSource(book(EUCLID_BOOK_I))
    expect(again.reused).toBe(true)
    expect(again.source.sourceId).toBe(first.source.sourceId)
    const passage = yield* store.getPassage({
      courseId,
      viewer: ada,
      sourceId: first.source.sourceId,
      from: "sec-4.47",
      to: "sec-4.47"
    })
    expect(passage.units[0]?.text).toContain("the square on the side subtending the right angle")
    const refused = yield* Effect.flip(store.addSource(book("No numbered items at all.")))
    expect(refused._tag).toBe("SourceUnreadable")
  })
})
