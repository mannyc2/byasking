import { SkillId } from "@tutor/domain"
import { simple, type StarterDiagram } from "./types.ts"

/** 82b to 84a: the boy's answers about the side of the double square, each tried and found wrong, until he is stuck. */
export const boyAnswers = simple({
  label: "The boy's answers about the double square",
  direction: "down",
  nodes: [
    { id: "side-2", text: "A side of two feet gives a square of four feet", madeBy: "source" },
    { id: "guess-4", text: "The boy: double the side, to four feet", madeBy: "source" },
    { id: "sixteen", text: "Four times four: sixteen feet, not eight", madeBy: "source" },
    { id: "guess-3", text: "The boy: then three feet", madeBy: "source" },
    { id: "nine", text: "Three times three: nine feet, not eight", madeBy: "source" },
    { id: "stuck", text: "The boy: I do not know", madeBy: "source" },
    { id: "eight", text: "The square on the diagonal is eight feet", madeBy: "source" }
  ],
  edges: [
    { from: "side-2", to: "guess-4", words: "the double square needs a double side?" },
    { from: "guess-4", to: "sixteen", words: "drawn" },
    { from: "sixteen", to: "guess-3", words: "between two and four" },
    { from: "guess-3", to: "nine", words: "drawn" },
    { from: "nine", to: "stuck" },
    { from: "stuck", to: "eight", words: "the line from corner to corner" }
  ],
  signals: {
    "guess-4": { state: "conflict" },
    "guess-3": { state: "conflict" },
    stuck: { state: "attention" },
    eight: { state: "agree" }
  }
})

/** 84d to 85b: four squares of four feet, a diagonal across each, and the square those diagonals enclose. */
export const diagonalSquare = simple({
  label: "Doubling the square on its diagonal",
  direction: "down",
  nodes: [
    { id: "first", text: "The square of four feet", madeBy: "source" },
    { id: "four", text: "Add three more like it and fill the corner: sixteen feet", madeBy: "source" },
    { id: "cut", text: "A line from corner to corner bisects each of the four", madeBy: "source" },
    { id: "inside", text: "The four lines enclose four halves, that is, two squares", madeBy: "source" },
    { id: "double", text: "Eight feet: double the first, on its diagonal", madeBy: "source" }
  ],
  edges: [
    { from: "first", to: "four", words: "four times as large" },
    { from: "four", to: "cut" },
    { from: "cut", to: "inside", words: "each cuts off half" },
    { from: "inside", to: "double", words: "four is twice two" }
  ],
  signals: { cut: { link: "link1" }, inside: { link: "link1" }, double: { state: "agree" } }
})

/** Why neither two nor three feet will do: the area of a square for each whole side, against the eight wanted. */
export const sidesAndAreas: StarterDiagram = {
  id: "sides-and-areas",
  skillId: SkillId.make("doubling"),
  title: "The area of a square for each side, and the eight feet wanted",
  source: {
    _tag: "Mermaid",
    text: [
      "xychart-beta",
      '  title "The area of a square for each side"',
      '  x-axis "Side in feet" [1, 2, 3, 4]',
      '  y-axis "Area in square feet" 0 --> 16',
      "  bar [1, 4, 9, 16]",
      "  line [8, 8, 8, 8]"
    ].join("\n")
  }
}
