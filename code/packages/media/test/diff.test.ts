import { describe, expect, it } from "@effect/vitest"
import { Schema } from "effect"
import {
  clampStep,
  CodeMorphSpec,
  evaluateSlotAnswer,
  type LineChange,
  type MorphLine,
  type MorphStep,
  type MorphTransition,
  MorphTransition as MorphTransitionSchema,
  morphExamples,
  planMorphTransition
} from "../src/index.ts"

const line = (id: string, code = id, rest: Partial<MorphLine> = {}): MorphLine => ({ id, code, ...rest })
const step = (id: string, ...lines: ReadonlyArray<MorphLine>): MorphStep => ({ id, title: id, caption: id, lines })
/** What happened to each line, by its id. */
const changes = ({ lines }: MorphTransition) => Object.fromEntries(lines.map(({ change, id }) => [id, change]))
const found = ({ lines }: MorphTransition, id: string): LineChange => {
  const line = lines.find((each) => each.id === id)
  if (line === undefined) throw new Error(`No line ${id}`)
  return line
}

describe("planMorphTransition", () => {
  it("says which lines come, go, stay and change", () => {
    const plan = planMorphTransition(
      step("a", line("one"), line("two"), line("three", "x = 1")),
      step("b", line("one"), line("new"), line("three", "x = 2")),
      { language: "python" }
    )
    expect(changes(plan)).toEqual({ one: "stay", new: "enter", three: "edit" })
    expect(plan.exits).toMatchObject([{ id: "two", fromIndex: 1, row: 1 }])
    expect(plan.counts).toEqual({ enter: 1, exit: 1, stay: 1, move: 0, edit: 1 })
    expect(plan).toMatchObject({ from: "a", to: "b", instant: false, slotChanged: false })
  })

  it("only calls it a move when a line changed places with another", () => {
    const pushed = planMorphTransition(
      step("a", line("one"), line("two")),
      step("b", line("new"), line("one"), line("two"))
    )
    expect(changes(pushed)).toEqual({ new: "enter", one: "stay", two: "stay" })
    expect(found(pushed, "two")).toMatchObject({ fromIndex: 1, toIndex: 2, deltaY: -1, moved: false })

    const swapped = planMorphTransition(
      step("a", line("one"), line("two"), line("three"), line("four")),
      step("b", line("four"), line("one"), line("two"), line("three"))
    )
    expect(changes(swapped)).toEqual({ four: "move", one: "stay", two: "stay", three: "stay" })
    expect(found(swapped, "four")).toMatchObject({ fromIndex: 3, toIndex: 0, deltaY: 3, moved: true })
  })

  it("counts an annotation as a row, since it takes one", () => {
    const plan = planMorphTransition(
      step("a", line("one", "one", { annotation: "why" }), line("two")),
      step("b", line("one"), line("two"))
    )
    expect(found(plan, "two").deltaY).toBe(1)
  })

  it("matches an edited line run by run: what stayed slides, what's new stands out, what went is listed", () => {
    const plan = planMorphTransition(
      step("a", line("call", "return fib(n)")),
      step("b", line("call", "return await fib(n + 1)")),
      { language: "typescript" }
    )
    const { gone, tokens } = found(plan, "call")
    const name = tokens.find(({ text }) => text === "fib")
    expect(name).toMatchObject({ changed: false, deltaX: -6 })
    expect(tokens.flatMap(({ changed, text }) => (changed && text.trim() !== "" ? [text.trim()] : []))).toEqual([
      "await",
      "+ 1"
    ])
    expect(gone).toEqual([])
    expect(tokens.map(({ text }) => text).join("")).toBe("return await fib(n + 1)")

    const renamed = planMorphTransition(step("a", line("x", "a = old")), step("b", line("x", "a = new_name")), {
      language: "python"
    })
    expect(found(renamed, "x").gone).toEqual([{ kind: "name", text: "old", column: 4 }])
  })

  it("says when a blank came, went or takes something else", () => {
    const [, , blank, filled] = morphExamples.python.steps
    if (blank === undefined || filled === undefined) throw new Error("The example lost a step")
    const plan = planMorphTransition(blank, filled, { language: "python" })
    expect(plan.slotChanged).toBe(true)
    expect(found(plan, "step")).toMatchObject({ change: "edit", slotChanged: true })
    expect(found(plan, "start").slotChanged).toBe(false)

    const before = found(planMorphTransition(undefined, blank, { language: "python" }), "step")
    expect(before.tokens.filter(({ slotId }) => slotId !== undefined)).toEqual([
      { kind: "plain", text: "", changed: false, deltaX: 0, slotId: "next" }
    ])
    // The learner isn't asked again: the line is all code now.
    expect(found(plan, "step").tokens.every(({ slotId }) => slotId === undefined)).toBe(true)
  })

  it("has nothing to move with no step before it", () => {
    const [first] = morphExamples.sql.steps
    if (first === undefined) throw new Error("The example lost a step")
    const plan = planMorphTransition(undefined, first, { language: "sql" })
    expect(plan).toMatchObject({ from: null, instant: true, exits: [], counts: { enter: 0, edit: 0 } })
  })

  it("cuts for reduced motion, and still says what changed", () => {
    const [from, to] = morphExamples.typescript.steps
    if (from === undefined || to === undefined) throw new Error("The example lost a step")
    const moving = planMorphTransition(from, to, { language: "typescript" })
    const still = planMorphTransition(from, to, { language: "typescript", reducedMotion: true })
    expect(still.instant).toBe(true)
    expect(still.exits).toEqual([])
    expect(
      still.lines.every(
        ({ deltaY, gone, tokens }) => deltaY === 0 && gone.length === 0 && tokens.every(({ deltaX }) => deltaX === 0)
      )
    ).toBe(true)
    expect(still.counts).toEqual(moving.counts)
    expect(changes(still)).toEqual(changes(moving))
  })

  const Lines = Schema.Array(
    Schema.Struct({
      id: Schema.Literals(["a", "b", "c", "d", "e", "f", "g", "h"]),
      code: Schema.Literals(["", "a", "a = b", "return a + b", "f(a, b)", "if a: b"])
    })
  )
  /** The first line with each id, as a step. */
  const stepOf = (lines: typeof Lines.Type): MorphStep =>
    step("s", ...lines.filter(({ id }, i) => lines.findIndex((each) => each.id === id) === i))

  it.prop(
    "holds together for any two steps",
    [Lines, Lines],
    ([before, after]) => {
      const [from, to] = [stepOf(before), stepOf(after)]
      const plan = planMorphTransition(from, to, { language: "python" })
      expect(plan.lines.map(({ id }) => id)).toEqual(to.lines.map(({ id }) => id))
      for (const { deltaY, fromIndex, toIndex, tokens } of plan.lines) {
        expect(tokens.map(({ text }) => text).join("")).toBe(to.lines[toIndex]?.code)
        // The distance takes a line back to exactly where it was.
        if (fromIndex !== null) expect(toIndex + deltaY).toBe(fromIndex)
      }
      const { counts } = plan
      expect(counts.enter + counts.stay + counts.move + counts.edit).toBe(to.lines.length)
      expect(counts.exit + to.lines.length - counts.enter).toBe(from.lines.length)
      // The lines that kept their order are never called moved.
      const kept = plan.lines.flatMap(({ fromIndex, moved }) => (fromIndex === null || moved ? [] : [fromIndex]))
      expect(kept).toEqual(kept.toSorted((a, b) => a - b))
      expect(Schema.is(MorphTransitionSchema)(plan)).toBe(true)
      expect(planMorphTransition(from, to, { language: "python" })).toEqual(plan)
    },
    { arbitrary: { runs: 400 } }
  )
})

describe("evaluateSlotAnswer", () => {
  const { python, typescript } = morphExamples
  const check = (value: string) => evaluateSlotAnswer(python, 2, "next", value).verdict

  it("doesn't mind how an answer is spaced", () => {
    expect(["b, a+b", "b, a + b", "  b,a+b  ", "b , a  +  b"].map(check)).toEqual(Array(4).fill("correct"))
  })

  it("gives the hint with a try that isn't right, and says nothing of an empty one", () => {
    expect(evaluateSlotAnswer(python, 2, "next", "a, b")).toEqual({
      slotId: "next",
      value: "a, b",
      verdict: "incorrect",
      hint: "After one round a should hold what b held, and b the sum of the two."
    })
    expect(check("   ")).toBe("empty")
    // Two names run together aren't two names.
    expect(check("b, ab")).toBe("incorrect")
  })

  it("minds the space inside a string, and the case of everything but SQL", () => {
    const asked = (language: "sql" | "go", answer: string, value: string) => {
      const slots = [{ id: "s", label: "it", answer }]
      const steps = [step("a", line("x", "{{s}}", { slots }))]
      return evaluateSlotAnswer({ language, steps }, 0, "s", value).verdict
    }
    expect(asked("go", '"a b"', '"ab"')).toBe("incorrect")
    expect(asked("sql", "GROUP BY skill", "group by Skill")).toBe("correct")
    expect(asked("sql", "'Open'", "'open'")).toBe("incorrect")
    expect(asked("go", "Name", "name")).toBe("incorrect")
  })

  it("lets a caller decide, and leaves an open question to the tutor", () => {
    const slots = [{ id: "s", label: "a name" }]
    const spec = { language: "go", steps: [step("a", line("x", "{{s}} := 1", { slots }))] } as const
    expect(evaluateSlotAnswer(spec, 0, "s", "total").verdict).toBe("ungraded")
    expect(evaluateSlotAnswer(spec, 0, "s", "total", (value) => /^[a-z]+$/.test(value)).verdict).toBe("correct")
  })

  it("knows a blank that isn't there", () => {
    expect(evaluateSlotAnswer(typescript, 0, "tag", "NoSuchUser").verdict).toBe("unknown")
    expect(evaluateSlotAnswer(typescript, 99, "tag", "NoSuchUser").verdict).toBe("unknown")
    expect(evaluateSlotAnswer(typescript, 3, "tag", "NoSuchUser").verdict).toBe("correct")
  })
})

describe("CodeMorphSpec", () => {
  const decode = Schema.decodeUnknownResult(CodeMorphSpec)
  const spec = (...steps: ReadonlyArray<MorphStep>) => ({ label: "x", language: "go", steps })

  it("takes the examples", () => {
    for (const example of Object.values(morphExamples)) expect(decode(example)).toMatchObject({ _tag: "Success" })
  })

  it.each([
    ["no steps", spec()],
    ["more than twenty", spec(...Array.from({ length: 21 }, (_, i) => step(`s${i}`, line("a"))))],
    ["two steps with one id", spec(step("a", line("a")), step("a", line("a")))],
    ["two lines with one id", spec(step("a", line("a"), line("a")))],
    ["a blank that isn't in the code", spec(step("a", line("a", "x", { slots: [{ id: "s", label: "it" }] })))],
    ["a focus on no line", spec({ ...step("a", line("a")), focusLineIds: ["b"] })],
    ["a line break in a line", spec(step("a", line("a", "x\ny")))],
    ["a character nobody can see", spec(step("a", line("a", "x\u202Ey")))]
  ])("refuses %s", (_, value) => {
    expect(decode(value)).toMatchObject({ _tag: "Failure" })
  })

  it("has a nearest step for any number", () => {
    const { sql } = morphExamples
    expect([-3, 0, 1.9, 99].map((index) => clampStep(sql, index))).toEqual([0, 0, 1, 3])
  })
})
