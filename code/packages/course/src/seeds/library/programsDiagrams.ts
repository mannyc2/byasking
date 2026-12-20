import { SkillId } from "@tutor/domain"
import type { SimpleDiagram } from "@tutor/diagram"
import { simple, type StarterDiagram } from "./types.ts"

type Step = readonly [expression: string, how?: string]

/** An evaluation trace as a flowchart: each expression, then the next, with the rule that rewrote it on the edge. */
const trace = (label: string, steps: ReadonlyArray<Step>, signals: SimpleDiagram["signals"] = {}): SimpleDiagram =>
  simple({
    label,
    direction: "down",
    nodes: steps.map(([text], index) => ({ id: `step-${index + 1}`, text, madeBy: "source" as const })),
    edges: steps.slice(1).map(([, how], index) => ({
      from: `step-${index + 1}`,
      to: `step-${index + 2}`,
      ...(how === undefined ? {} : { words: how })
    })),
    signals
  })

/** Section 1's trace: substitute the arguments into the body until only a value is left. */
export const substitution = trace(
  "Evaluating (sum-of-squares 3 4) by substitution",
  [
    ["(sum-of-squares 3 4)"],
    ["(+ (square 3) (square 4))", "replace a by 3 and b by 4"],
    ["(+ (* 3 3) (* 4 4))", "replace x in the body of square"],
    ["(+ 9 16)", "apply *"],
    ["25", "apply +"]
  ],
  { "step-5": { state: "agree" } }
)

/** Section 2's recursive trace: deferred multiplications pile up, then are paid off. */
export const recursive = trace(
  "A linear recursive process: (factorial 3)",
  [
    ["(factorial 3)"],
    ["(* 3 (factorial 2))", "defer * 3"],
    ["(* 3 (* 2 (factorial 1)))", "defer * 2"],
    ["(* 3 (* 2 (* 1 (factorial 0))))", "defer * 1"],
    ["(* 3 (* 2 (* 1 1)))", "(factorial 0) is 1"],
    ["(* 3 (* 2 1))", "multiply"],
    ["(* 3 2)", "multiply"],
    ["6", "multiply"]
  ],
  { "step-4": { state: "attention" }, "step-8": { state: "agree" } }
)

/** Section 2's iterative trace: three numbers carry the whole state, and the expression never grows. */
export const iterative = trace(
  "A linear iterative process: (factorial 3)",
  [
    ["(factorial 3)"],
    ["(fact-iter 1 1 3)", "start the product and the counter at 1"],
    ["(fact-iter 1 2 3)", "product times counter, counter plus 1"],
    ["(fact-iter 2 3 3)", "product times counter, counter plus 1"],
    ["(fact-iter 6 4 3)", "product times counter, counter plus 1"],
    ["6", "counter is past max-count"]
  ],
  { "step-2": { link: "link1" }, "step-5": { link: "link1" }, "step-6": { state: "agree" } }
)

/** Section 4: where add-five finds n. The closure keeps the frame make-adder's call made. */
export const closure = simple({
  label: "Where (add-five 10) finds x and n",
  direction: "down",
  nodes: [
    { id: "global", text: "Global environment: make-adder, add-five", madeBy: "source" },
    { id: "frame", text: "Frame of (make-adder 5): n is 5", madeBy: "source" },
    { id: "closure", text: "add-five: the code (lambda (x) (+ x n)) with that frame", madeBy: "source" },
    { id: "call", text: "Frame of (add-five 10): x is 10", madeBy: "source" },
    { id: "body", text: "(+ x n) is (+ 10 5), which is 15", madeBy: "source" }
  ],
  edges: [
    { from: "global", to: "frame", words: "make-adder is called" },
    { from: "frame", to: "closure", words: "the lambda is evaluated here" },
    { from: "closure", to: "call", words: "applied to 10" },
    { from: "call", to: "body", words: "x from the call, n from the frame" }
  ],
  signals: { frame: { link: "link1" }, "call>body": { link: "link1" }, body: { state: "agree" } }
})

/** Section 5: how Y turns a step that takes "the rest of the recursion" into a procedure that recurs. */
export const fixedPoint = simple({
  label: "What Y does with one step of factorial",
  direction: "down",
  nodes: [
    { id: "step", text: "f takes self and returns a procedure of n that calls self on n minus 1", madeBy: "source" },
    { id: "apply", text: "(Y f) applies (lambda (x) (f ...)) to itself", madeBy: "source" },
    { id: "delay", text: "(lambda (v) ((x x) v)) waits for an argument before applying x to x", madeBy: "source" },
    { id: "fixed", text: "fact behaves exactly like (f fact): a fixed point of f", madeBy: "source" },
    { id: "run", text: "(fact 5) is 120", madeBy: "source" }
  ],
  edges: [
    { from: "step", to: "apply", words: "given to Y" },
    { from: "apply", to: "delay", words: "self is bound to" },
    { from: "delay", to: "fixed", words: "each call unrolls one more step" },
    { from: "fixed", to: "run" }
  ],
  signals: { delay: { state: "attention" }, fixed: { link: "link1" }, run: { state: "agree" } }
})

/** The two shapes side by side: what each holds on to at its fullest, as n grows. */
export const shapes: StarterDiagram = {
  id: "process-shapes",
  skillId: SkillId.make("recursion-iteration"),
  title: "What (factorial n) holds on to as n grows",
  source: {
    _tag: "Mermaid",
    text: [
      "xychart-beta",
      '  title "What (factorial n) holds on to as n grows"',
      '  x-axis "n" [1, 2, 3, 4, 5, 6]',
      '  y-axis "Deferred multiplications or state variables" 0 --> 7',
      "  line [1, 2, 3, 4, 5, 6]",
      "  line [3, 3, 3, 3, 3, 3]"
    ].join("\n")
  }
}
