import { CourseId, SkillId } from "@tutor/domain"
import { PROGRAMS_AND_PROCESSES } from "../texts/programsText.ts"
import { programsBeats } from "./programsBeats.ts"
import { closure, fixedPoint, iterative, recursive, shapes, substitution } from "./programsDiagrams.ts"
import { skill, type StarterCourse } from "./types.ts"

/**
 * Programs and Processes: evaluation by substitution first, then the shapes processes take, then procedures as
 * values, closures and recursion without names. Citations are `[[Programs and Processes sec-2.5]]`: section 2,
 * paragraph or code block 5.
 */
const skills = [
  skill("substitution", "Evaluate a combination by the substitution model"),
  skill("applicative-order", "Tell applicative order from normal order", "substitution"),
  skill("recursion-iteration", "Tell a recursive process from an iterative one by its trace", "substitution"),
  skill("tail-calls", "See an iterative process in a recursive procedure", "recursion-iteration"),
  skill("higher-order", "Abstract a pattern into a procedure that takes procedures", "substitution"),
  skill("closures", "Say what a closure remembers, and where a free variable is found", "higher-order"),
  skill("state", "Explain why assignment breaks the substitution model", "closures"),
  skill(
    "self-application",
    "Recur without a name by passing a procedure to itself",
    "higher-order",
    "recursion-iteration"
  ),
  skill(
    "y-combinator",
    "Derive the applicative-order Y combinator",
    "self-application",
    "closures",
    "applicative-order"
  )
]

const s = (id: string) => SkillId.make(id)

export const programs: StarterCourse = {
  courseId: CourseId.make("programs-and-processes"),
  title: "Programs and Processes: Lambda Calculus Foundations",
  description:
    "How a procedure becomes a process: the substitution model, recursive and iterative shapes, procedures as values, closures and lexical scope, and the Y combinator, with every step traced in Scheme.",
  summary:
    "The first version: five sections of an original CC0 text, evaluation traces you can check by hand, and code walks.",
  skills,
  sources: [
    {
      title: "Programs and Processes",
      edition: "First edition, written for this catalogue (2026)",
      translator: "Original English",
      licence: "CC0 1.0: dedicated to the public domain; the code is also offered under the MIT licence",
      format: "markdown",
      text: PROGRAMS_AND_PROCESSES
    }
  ],
  diagrams: [
    { id: "substitution-trace", skillId: s("substitution"), title: substitution.label, source: substitution },
    { id: "recursive-trace", skillId: s("recursion-iteration"), title: recursive.label, source: recursive },
    { id: "iterative-trace", skillId: s("recursion-iteration"), title: iterative.label, source: iterative },
    shapes,
    { id: "closure-frames", skillId: s("closures"), title: closure.label, source: closure },
    { id: "fixed-point", skillId: s("y-combinator"), title: fixedPoint.label, source: fixedPoint }
  ],
  beats: programsBeats
}
