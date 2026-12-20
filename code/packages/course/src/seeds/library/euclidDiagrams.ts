import { SkillId } from "@tutor/domain"
import { simple, type StarterDiagram } from "./types.ts"

const s = (id: string) => SkillId.make(id)

/** I.1 as its construction runs: each step and the postulate, definition or common notion that licenses it. */
export const equilateral = simple({
  label: "Constructing an equilateral triangle on AB",
  direction: "down",
  nodes: [
    { id: "given", text: "AB is the given finite straight line", madeBy: "source" },
    { id: "circle-a", text: "Circle with centre A and distance AB", madeBy: "source" },
    { id: "circle-b", text: "Circle with centre B and distance BA", madeBy: "source" },
    { id: "join", text: "Join C, where the circles cut, to A and to B", madeBy: "source" },
    { id: "radii", text: "AC equals AB, and BC equals BA", madeBy: "source" },
    { id: "equal", text: "CA equals CB, so all three sides are equal", madeBy: "source" }
  ],
  edges: [
    { from: "given", to: "circle-a", words: "Post. 3" },
    { from: "given", to: "circle-b", words: "Post. 3" },
    { from: "circle-a", to: "join", words: "Post. 1" },
    { from: "circle-b", to: "join", words: "Post. 1" },
    { from: "join", to: "radii", words: "Def. 15" },
    { from: "radii", to: "equal", words: "C.N. 1" }
  ],
  signals: { radii: { link: "link1" }, equal: { state: "agree" }, "radii>equal": { link: "link1" } }
})

/** I.32: a parallel through C carries the triangle's two angles to the straight line at C. */
export const angleSum = simple({
  label: "Why the angles of a triangle make two right angles",
  direction: "down",
  nodes: [
    { id: "produce", text: "Produce BC to D", madeBy: "source" },
    { id: "parallel", text: "Draw CE through C parallel to AB", madeBy: "source" },
    { id: "alternate", text: "Angle ACE equals angle BAC", madeBy: "source" },
    { id: "exterior", text: "Angle ECD equals angle ABC", madeBy: "source" },
    { id: "whole", text: "Angle ACD equals BAC and ABC together", madeBy: "source" },
    { id: "line", text: "ACD and ACB make two right angles", madeBy: "source" },
    { id: "sum", text: "ABC, BCA and CAB make two right angles", madeBy: "source" }
  ],
  edges: [
    { from: "produce", to: "parallel", words: "I.31" },
    { from: "parallel", to: "alternate", words: "I.29" },
    { from: "parallel", to: "exterior", words: "I.29" },
    { from: "alternate", to: "whole" },
    { from: "exterior", to: "whole" },
    { from: "whole", to: "sum", words: "add ACB to each" },
    { from: "line", to: "sum", words: "I.13" }
  ],
  signals: {
    parallel: { link: "link1" },
    alternate: { link: "link2" },
    exterior: { link: "link2" },
    sum: { state: "agree" }
  }
})

/** I.47 as a chain of earlier propositions: the windmill figure's steps, each with the proposition it uses. */
export const pythagoras = simple({
  label: "The proof of I.47, step by step",
  direction: "down",
  nodes: [
    { id: "squares", text: "Describe squares on BC, BA and AC", madeBy: "source" },
    { id: "al", text: "Draw AL through A parallel to BD", madeBy: "source" },
    { id: "straight", text: "CA is in a straight line with AG", madeBy: "source" },
    { id: "congruent", text: "Triangle ABD equals triangle FBC", madeBy: "source" },
    { id: "bl", text: "Parallelogram BL is double of triangle ABD", madeBy: "source" },
    { id: "gb", text: "Square GB is double of triangle FBC", madeBy: "source" },
    { id: "half", text: "BL equals GB, and likewise CL equals HC", madeBy: "source" },
    { id: "done", text: "Square BDEC equals squares GB and HC", madeBy: "source" }
  ],
  edges: [
    { from: "squares", to: "al", words: "I.46 then I.31" },
    { from: "squares", to: "straight", words: "I.14" },
    { from: "straight", to: "congruent", words: "I.4" },
    { from: "congruent", to: "bl", words: "I.41" },
    { from: "congruent", to: "gb", words: "I.41" },
    { from: "al", to: "bl" },
    { from: "bl", to: "half" },
    { from: "gb", to: "half" },
    { from: "half", to: "done", words: "C.N. 2" }
  ],
  signals: { bl: { link: "link1" }, gb: { link: "link2" }, done: { state: "agree" } }
})

/** Book I's deductive spine: which propositions the five proved here stand on, drawn by effect-diagram from Mermaid. */
export const spine: StarterDiagram = {
  id: "book-one-spine",
  skillId: s("prop-47"),
  title: "What I.47 stands on",
  source: {
    _tag: "Mermaid",
    text: [
      "flowchart BT",
      '  P["Postulates 1 and 3"] --> I1["I.1 equilateral triangle"]',
      '  CN["Common notions"] --> I4["I.4 side-angle-side"]',
      '  I1 --> I3["I.3 cut off an equal line"]',
      '  I3 --> I5["I.5 isosceles base angles"]',
      "  I4 --> I5",
      '  P5["Postulate 5"] --> I29["I.29 alternate angles"]',
      '  I29 --> I32["I.32 angle sum"]',
      '  I31["I.31 draw a parallel"] --> I32',
      '  I29 --> I41["I.41 parallelogram double of triangle"]',
      '  I31 --> I46["I.46 square on a line"]',
      '  I4 --> I47["I.47 Pythagoras"]',
      "  I41 --> I47",
      "  I46 --> I47"
    ].join("\n")
  }
}
