import { CourseId, SkillId } from "@tutor/domain"
import { EUCLID_BOOK_I } from "../texts/euclidText.ts"
import { euclidBeats } from "./euclidBeats.ts"
import { euclidParallelBeats } from "./euclidParallelBeats.ts"
import { angleSum, equilateral, pythagoras, spine } from "./euclidDiagrams.ts"
import { skill, type StarterCourse } from "./types.ts"

/**
 * Book I of the Elements as Euclid builds it: every skill is a proposition or a group of them, and each one needs
 * exactly the propositions its proof cites. Citations use the heading scheme Euclid's numbering is stored under:
 * `sec-1` definitions, `sec-2` postulates, `sec-3` common notions, `sec-4` propositions, so I.47 is `sec-4.47`.
 */
const skills = [
  skill("first-principles", "Read the definitions, postulates and common notions"),
  skill("prop-1", "Construct an equilateral triangle on a given line (I.1)", "first-principles"),
  skill("prop-4", "Prove side-angle-side by superposition (I.4)", "first-principles"),
  skill("prop-5", "Prove the base angles of an isosceles triangle equal (I.5)", "prop-1", "prop-4"),
  skill("parallels", "Use the parallel postulate for alternate angles (I.27 to I.31)", "prop-1", "prop-4"),
  skill("prop-32", "Prove the angles of a triangle make two right angles (I.32)", "parallels"),
  skill("areas", "Compare parallelograms and triangles in the same parallels (I.35 to I.41)", "prop-4", "parallels"),
  skill("prop-46", "Describe a square on a given line (I.46)", "parallels"),
  skill("prop-47", "Prove the theorem of Pythagoras (I.47)", "prop-4", "areas", "prop-46"),
  skill("prop-48", "Prove the converse of the theorem of Pythagoras (I.48)", "prop-47")
]

const s = (id: string) => SkillId.make(id)

export const euclid: StarterCourse = {
  courseId: CourseId.make("euclid-elements-1"),
  title: "Euclid's Elements, Book I",
  description:
    "From a point that has no part to the theorem of Pythagoras: definitions, postulates and common notions, then the proofs of I.1, I.4, I.5, I.32 and I.47, each standing on the ones before it.",
  summary:
    "The first version: Heath's Book I with five full proofs, a deductive skill map, proof diagrams and checked beats.",
  skills,
  sources: [
    {
      title: "Elements",
      edition: "The Thirteen Books of Euclid's Elements, Cambridge 1908, as Perseus has it (Perseus:text:1999.01.0086)",
      translator: "Sir Thomas L. Heath",
      licence: "Public domain (published 1908; Heath died 1940)",
      format: "euclid",
      text: EUCLID_BOOK_I
    }
  ],
  diagrams: [
    { id: "equilateral", skillId: s("prop-1"), title: equilateral.label, source: equilateral },
    { id: "angle-sum", skillId: s("prop-32"), title: angleSum.label, source: angleSum },
    { id: "pythagoras", skillId: s("prop-47"), title: pythagoras.label, source: pythagoras },
    spine
  ],
  beats: [...euclidBeats, ...euclidParallelBeats]
}
