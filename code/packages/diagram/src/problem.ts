/**
 * What the engine says when something is wrong, in the tutor's own wire shape: an effect-diagram `Problem` as a
 * `DiagramProblem`, and the one error every function here fails with.
 */
import * as Problem from "@effect-diagram/doc/Problem"
import { ErrorReporter, Schema } from "effect"
import { fromEnginePatch } from "./patch.ts"
import { DiagramProblem, DiagramTypeName } from "./types.ts"

/** A diagram, or a change to one, that can't be taken as it is, with every reason found. */
export class DiagramRefused extends Schema.TaggedError<DiagramRefused, { readonly brand: unique symbol }>()(
  "DiagramRefused",
  {
    /** The type it was read as, or null when the text names none. */
    type: Schema.NullOr(DiagramTypeName),
    problems: Schema.Array(DiagramProblem)
  }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    const [first] = this.problems
    const why = first === undefined ? "" : ` ${first.at === "" ? "" : `At ${first.at}: `}${first.message}.`
    return `The diagram can't be used as it is.${why} Fix: apply the problems' fix patches, or check the diagram again.`
  }
}

const toProblem = ({ at, code, fix, message, severity }: Problem.Problem): DiagramProblem => ({
  code,
  severity,
  at,
  message,
  ...(fix === undefined ? {} : { fix: fromEnginePatch(fix) })
})

/**
 * Whether a problem is only the strike through a node the look draws as given up: the engine warns that its words lie
 * over a line, and the line is the node's own.
 */
export const isStrike = ({ at, code, related }: Problem.Problem): boolean =>
  code === "overlap" && related?.length === 1 && related[0]?.startsWith(`${at.slice(1)}#`) === true

/** The engine's problems on the wire, each said once, the look's own strikes left out. */
export const toProblems = (problems: Iterable<Problem.Problem>): ReadonlyArray<DiagramProblem> => {
  const seen = new Map<string, DiagramProblem>()
  for (const problem of problems) {
    const key = JSON.stringify([problem.code, problem.at, problem.message])
    if (!isStrike(problem) && !seen.has(key)) seen.set(key, toProblem(problem))
  }
  return [...seen.values()]
}

/** A refusal for one reason the engine has no words for. */
export const refusedFor = (type: DiagramTypeName | null, code: string, at: string, message: string): DiagramRefused =>
  new DiagramRefused({ type, problems: [{ code, severity: "error", at, message }] })

/** The engine's error as a refusal, with its problems. */
export const refusedBy =
  (type: DiagramTypeName | null) =>
  (error: Problem.DiagramError): DiagramRefused =>
    error.reason._tag === "TooLarge"
      ? refusedFor(
          type,
          "too-large",
          "",
          `the diagram has ${error.reason.actual} ${error.reason.limit}; the most is ${error.reason.max}`
        )
      : new DiagramRefused({ type, problems: toProblems(error.reason.problems) })
