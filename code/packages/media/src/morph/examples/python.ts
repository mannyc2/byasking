import type { CodeMorphSpec, MorphSlot } from "../schema.ts"

const next: MorphSlot = {
  id: "next",
  label: "the next pair",
  answer: "b, a+b",
  placeholder: "?, ?",
  hint: "After one round a should hold what b held, and b the sum of the two."
}

/** One function that gets faster, then smaller. The learner writes the line that makes it work. */
export const fibonacci: CodeMorphSpec = {
  label: "Fibonacci, three ways",
  language: "python",
  steps: [
    {
      id: "naive",
      title: "As it's defined",
      caption: "This is the definition, word for word. It works out the same numbers again and again, so it's slow.",
      focusLineIds: ["recurse"],
      lines: [
        { id: "def", code: "def fib(n):" },
        { id: "base", code: "    if n < 2:" },
        { id: "base-value", code: "        return n" },
        {
          id: "recurse",
          code: "    return fib(n-1) + fib(n-2)",
          signal: { state: "attention" },
          annotation: "Each call makes two more"
        }
      ]
    },
    {
      id: "memo",
      title: "With a memory",
      caption: "Now each number is worked out once and kept. It's fast, but it keeps every number up to n.",
      focusLineIds: ["cache"],
      lines: [
        { id: "import", code: "from functools import cache" },
        { id: "gap", code: "" },
        { id: "cache", code: "@cache", signal: { link: "link1" } },
        { id: "def", code: "def fib(n):" },
        { id: "base", code: "    if n < 2:" },
        { id: "base-value", code: "        return n" },
        { id: "recurse", code: "    return fib(n-1) + fib(n-2)" }
      ]
    },
    {
      id: "blank",
      title: "Two numbers",
      caption: "Only the last two numbers are ever needed, so keep just those. What should the next pair be?",
      focusLineIds: ["step"],
      lines: [
        { id: "def", code: "def fib(n):" },
        { id: "start", code: "    a, b = 0, 1" },
        { id: "loop", code: "    for _ in range(n):" },
        { id: "step", code: "        a, b = {{next}}", slots: [next] },
        { id: "base-value", code: "    return a" }
      ]
    },
    {
      id: "iterative",
      title: "Constant space",
      caption:
        "Both sides are worked out before either name changes, so one line does it. It keeps two numbers, however large n is.",
      focusLineIds: ["start", "step"],
      lines: [
        { id: "def", code: "def fib(n):" },
        { id: "start", code: "    a, b = 0, 1", signal: { link: "link1" } },
        { id: "loop", code: "    for _ in range(n):" },
        { id: "step", code: "        a, b = {{next}}", slots: [next], editable: false, signal: { link: "link1" } },
        { id: "base-value", code: "    return a" }
      ]
    }
  ]
}
