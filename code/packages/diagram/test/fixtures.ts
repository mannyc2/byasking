import type { DiagramSource } from "../src/types.ts"

/** Meno's paradox as a beat puts it up: a premise from the text, the tutor's reading, and the learner's own answer. */
export const paradox = {
  _tag: "Simple",
  label: "Can virtue be taught?",
  nodes: [
    { id: "know", text: "You know it", madeBy: "source" },
    { id: "need", text: "You need not inquire", madeBy: "tutor" },
    { id: "mine", text: "Inquiry is recollection", madeBy: "learner" }
  ],
  edges: [
    { from: "know", to: "need", words: "so" },
    { from: "mine", to: "need", against: true }
  ],
  signals: {
    know: { link: "link1" },
    need: { link: "link2", state: "conflict" },
    "know>need": { state: "attention" }
  }
} as const satisfies DiagramSource

/** A source premise, the tutor's step, and a part nobody signed. */
export const steps = {
  nodes: [
    { id: "a", label: "A", class: "made-source" },
    { id: "b", label: "B", class: "made-tutor" },
    { id: "c", label: "C" }
  ],
  edges: [{ from: "a", to: "c" }]
}
