import { CourseId } from "@tutor/domain"
import { PROGRAMS_AND_PROCESSES } from "../texts/programsText.ts"
import { programsBeats } from "./programsBeats.ts"
import { closure, fixedPoint, iterative, recursive, shapes, substitution } from "./programsDiagrams.ts"
import { drawing, skill, type StarterCourse } from "./types.ts"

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
    drawing("substitution-trace", "substitution", substitution),
    drawing("recursive-trace", "recursion-iteration", recursive),
    drawing("iterative-trace", "recursion-iteration", iterative),
    shapes,
    drawing("closure-frames", "closures", closure),
    drawing("fixed-point", "y-combinator", fixedPoint)
  ],
  beats: programsBeats
}
