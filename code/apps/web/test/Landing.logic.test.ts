import { describe, expect, it } from "@effect/vitest"
import { captionText } from "@tutor/ui/logic"
import { figureOf, figureStates, figureWords } from "../src/landing/figure.logic.ts"
import { captionOf, whyOf } from "../src/landing/lesson.logic.ts"
import {
  answered,
  beatOf,
  CHOICES,
  firstReading,
  firstReviewDays,
  outcomeOf,
  READINGS,
  readAnswer,
  reviewWords,
  type SandboxModel,
  startingModel
} from "../src/landing/sandbox.logic.ts"
import { guideFor, SURFACE_TABS, terminalSignIn, tokenConfig } from "../src/landing/surfaces.logic.ts"
import { ARCHITECTURE, PLANS, PLEDGES } from "../src/landing/trust.logic.ts"

/** Words between two values with a mark for a separator: Decision 14 asks for each in its own place. */
const SEPARATED = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

const after = (...typed: ReadonlyArray<string>): SandboxModel =>
  typed.reduce((model, one) => answered(model, readAnswer(one)), startingModel)

describe("reading an answer", () => {
  it("takes a number, a number word, or twice the side as a length", () => {
    expect(readAnswer("4")).toEqual({ _tag: "Length", side: 4 })
    expect(readAnswer(" 2,5 ")).toEqual({ _tag: "Length", side: 2.5 })
    expect(readAnswer("Three")).toEqual({ _tag: "Length", side: 3 })
    expect(readAnswer("double it")).toEqual({ _tag: "Length", side: 4 })
    expect(readAnswer("twice as long")).toEqual({ _tag: "Length", side: 4 })
    // "Two times" is twice the side, not a side of two.
    expect(readAnswer("two times the side")).toEqual({ _tag: "Length", side: 4 })
    expect(readAnswer("a side of two")).toEqual({ _tag: "Length", side: 2 })
  })

  it("takes the diagonal by name, as a root, or by its length", () => {
    for (const typed of ["the diagonal", "Corner to corner", "√8", "sqrt 8", "2√2", "2 √ 2", "2.83", "2.828"]) {
      expect(readAnswer(typed), typed).toEqual({ _tag: "Diagonal" })
    }
    expect(readAnswer("2.8")).toEqual({ _tag: "Length", side: 2.8 })
  })

  it("says why it can't take what has no side, or a side too long to draw", () => {
    expect(readAnswer("a banana")).toEqual({ words: "a banana", why: "no-side" })
    expect(readAnswer("0")).toEqual({ words: "0", why: "no-side" })
    expect(readAnswer("7")).toEqual({ words: "7", why: "too-long" })
    // An answer it can't read stays in the bar, and nothing on the stage moves.
    const kept = answered({ ...startingModel, typed: "a banana" }, readAnswer("a banana"))
    expect(kept).toMatchObject({ tries: [], typed: "a banana", unread: { why: "no-side" } })
  })
})

describe("the lesson's beats", () => {
  it("asks, then answers a miss with a reading, then ends on the diagonal", () => {
    expect(beatOf(startingModel)).toBe("ask")
    expect(after("4")).toMatchObject({ reading: "doubles" })
    expect(beatOf(after("4"))).toBe("missed")
    expect(after("3").reading).toBe("between")
    expect(after("5").reading).toBe("longer")
    // A side no longer than the first has nothing to read into: the count says it all.
    expect(firstReading(2)).toBe("")
    expect(beatOf(after("4", "the diagonal"))).toBe("found")
    expect(READINGS.map(({ value }) => value)).toEqual(["doubles", "between", "longer"])
    expect(CHOICES.map(({ value }) => readAnswer(value))).toEqual([
      { _tag: "Length", side: 4 },
      { _tag: "Length", side: 3 },
      { _tag: "Diagonal" }
    ])
  })

  it("rates the check as the server would, and sets the first review FSRS-6 would", () => {
    expect(outcomeOf(after("4"))).toBeUndefined()
    expect(outcomeOf(after("the diagonal"))).toMatchObject({ prompted: false, rating: "good", reviewDays: 3 })
    expect(outcomeOf(after("4", "3", "the diagonal"))).toMatchObject({ prompted: true, rating: "hard", reviewDays: 2 })
    expect([firstReviewDays("again"), firstReviewDays("easy")]).toEqual([1, 8])
    expect([reviewWords(1), reviewWords(2)]).toEqual(["in 1 day", "in 2 days"])
  })

  it("says each beat in the caption, and asks a harder question after a second miss", () => {
    expect(captionText(captionOf(startingModel))).toContain("What side would give a square twice as big, holding 8?")
    expect(captionText(captionOf(after("4")))).toContain("A side of 4 makes 16 small squares, not 8.")
    expect(captionText(captionOf(after("4")))).toContain("What side gives exactly 8?")
    expect(captionText(captionOf(after("4", "3")))).toContain("Is there a line already drawn in the first square")
    expect(captionText(captionOf(after("the diagonal")))).toContain("First try.")
    expect(captionText(captionOf(after("4", "the diagonal")))).toContain("by being asked again")
  })

  it("gives its reasons from the Meno, and only for the reading it states", () => {
    const why = whyOf(4, "doubles")
    expect(why.claim).not.toBe("")
    expect(why.evidence.map(({ from }) => from)).toContain("Meno 82e")
  })
})

describe("the figure", () => {
  const models = [
    startingModel,
    after("1"),
    after("2"),
    after("2.5"),
    after("3"),
    after("4"),
    after("6"),
    after("4", "the diagonal")
  ]

  it("draws each beat with words for it, and the marks that carry a signal", () => {
    expect(figureWords(startingModel).title).toBe("A square with sides of 2")
    expect(figureWords(after("4")).title).toBe("Your square with sides of 4")
    expect(figureWords(after("the diagonal")).title).toBe("The square on the diagonal")
    expect([...figureStates(after("4")).values()]).toContain("conflict")
    expect([...figureStates(after("4")).values()]).toContain("own")
    expect([...figureStates(after("the diagonal")).values()]).toContain("agree")
    expect([...figureStates(after("the diagonal")).values()]).not.toContain("conflict")
  })

  it("draws every mark a state names, and counts a square of 1 as one small square", () => {
    for (const model of models) {
      const ids = new Set(figureOf(model).marks.map((mark) => mark.id))
      for (const id of figureStates(model).keys())
        expect(ids.has(id), `${id} in ${figureWords(model).title}`).toBe(true)
    }
    expect(figureOf(after("1")).marks.find(({ id }) => id === "count")).toMatchObject({ label: "1 small square" })
    expect(figureWords(after("2.5")).description).toContain("6.25 small squares")
  })
})

describe("the ways in, and the trust section", () => {
  it("gives every surface a guide with no separator in its words", () => {
    for (const { value } of SURFACE_TABS) {
      const guide = guideFor(value, "https://tutor.example")
      const words = [guide.lead, ...guide.steps, ...guide.facts.flatMap(({ label, value: v }) => [label, v])]
      for (const text of words) expect(text.match(SEPARATED)?.[0], `${value}: ${text}`).toBeUndefined()
      expect(guide.steps.length, value).toBeGreaterThan(0)
    }
    expect(guideFor("claude-code", "https://tutor.example").copy?.text).toBe(
      "claude mcp add --transport http tutor https://tutor.example/mcp"
    )
    expect(tokenConfig("https://tutor.example/mcp").join("\n")).toContain("Bearer stp_")
    expect(terminalSignIn("https://tutor.example").join("\n")).toContain("tutor.example/device")
  })

  it("draws the architecture with every edge between nodes it has, and makes no promise it can't keep", () => {
    const ids = new Set(ARCHITECTURE.nodes.map(({ id }) => id))
    for (const edge of ARCHITECTURE.edges) {
      expect(ids.has(edge.from), edge.from).toBe(true)
      expect(ids.has(edge.to), edge.to).toBe(true)
    }
    const words = [
      ...PLEDGES.flatMap(({ body, title }) => [title, body]),
      ...PLANS.flatMap((plan) => Object.values(plan).flat())
    ]
    for (const text of words.filter((one): one is string => typeof one === "string")) {
      expect(text.match(SEPARATED)?.[0], text).toBeUndefined()
      // No price is made up: Hosted's price is the billing lane's to set.
      expect(text, text).not.toMatch(/[$€£]\s?\d/)
    }
  })
})

describe("the first miss", () => {
  it("strikes nothing in the caption (decision 15): a conflict mark there is drawn as a strike", () => {
    for (const side of ["1", "2", "3", "4", "6"]) {
      const marked = captionOf(after(side)).says.flatMap((phrase) =>
        typeof phrase === "string" ? [] : [phrase.signal]
      )
      expect(marked, side).not.toContainEqual({ state: "conflict" })
    }
  })
})
