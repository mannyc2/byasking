import { CourseId, SkillId } from "@tutor/domain"
import { MENO_70A_86C } from "../texts/menoText.ts"
import { menoBeats } from "./menoBeats.ts"
import { boyAnswers, diagonalSquare, sidesAndAreas } from "./menoDiagrams.ts"
import { menoSquareBeats } from "./menoSquareBeats.ts"
import { skill, type StarterCourse } from "./types.ts"

/**
 * The Meno from its first question to the return to it: what virtue is, Meno's paradox, recollection, the boy and the
 * square, and why enquiry is worth it. Cited by Stephanus page and section, `[[Meno 82e]]`.
 */
const skills = [
  skill("definitions", "Ask for the one nature every case of virtue shares"),
  skill("refutation", "Test a definition of virtue against a counterexample", "definitions"),
  skill("paradox", "State Meno's paradox of enquiry", "refutation"),
  skill("recollection", "Explain the theory that learning is recollection", "paradox"),
  skill("doubling", "Find why doubling the side doesn't double the square", "recollection"),
  skill("perplexity", "Say why the boy is better off for knowing he doesn't know", "doubling"),
  skill("diagonal", "Double a square on its diagonal", "doubling", "perplexity"),
  skill("true-opinion", "Tell true notions from knowledge", "diagonal", "recollection"),
  skill(
    "hypothesis",
    "Take up a question before its terms are defined, as the dialogue does next",
    "true-opinion",
    "paradox"
  )
]

const s = (id: string) => SkillId.make(id)

export const meno: StarterCourse = {
  courseId: CourseId.make("plato-meno-70-86"),
  title: "Plato's Meno: Virtue, Enquiry and Recollection",
  description:
    "Can virtue be taught? Meno's definitions and their refutation, his paradox of enquiry, Socrates' answer that learning is recollection, and the slave boy who finds the side of the double square.",
  summary:
    "The first version: Jowett's Meno from 70a to 86c with Stephanus numbers, argument maps, and the square drawn step by step.",
  skills,
  sources: [
    {
      title: "Meno",
      edition: "Project Gutenberg ebook 1643, 70a to 86c, Stephanus sections placed from Burnet's Greek on Perseus",
      translator: "Benjamin Jowett",
      licence: "Public domain (Jowett died 1893)",
      format: "stephanus",
      text: MENO_70A_86C
    }
  ],
  diagrams: [
    { id: "boy-answers", skillId: s("doubling"), title: boyAnswers.label, source: boyAnswers },
    sidesAndAreas,
    { id: "diagonal-square", skillId: s("diagonal"), title: diagonalSquare.label, source: diagonalSquare }
  ],
  beats: [...menoBeats, ...menoSquareBeats]
}
