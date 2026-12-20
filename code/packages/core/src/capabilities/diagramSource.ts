import { Array as Arr, Match, Option, Result, Schema } from "effect"
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Mermaid from "@effect-diagram/core/Mermaid"
import * as Patch from "@effect-diagram/doc/Patch"
import * as Problem from "@effect-diagram/doc/Problem"
import * as Types from "@effect-diagram/types/Types"
import {
  DIAGRAM_TYPES,
  type DiagramDirection,
  type DiagramPatch,
  type DiagramProblem,
  type DiagramSource,
  type DiagramTypeName
} from "@tutor/diagram/types"

// Where a diagram comes from: the 33 built-in types by their folder names, a source read as one of them, and
// effect-diagram's problems in the shape the tutor's tools answer with.

/** A built-in type by its folder name (`gitgraph`); effect-diagram's own name may differ (`gitGraph`). */
export const diagramOf = (folder: DiagramTypeName): Diagram.Any => Types.byFolder[folder].mermaid.diagram

const FOLDER_BY_NAME: ReadonlyMap<string, DiagramTypeName> = new Map(
  DIAGRAM_TYPES.map((folder) => [diagramOf(folder).name, folder])
)

/** The folder of a type effect-diagram names, such as the one a Mermaid text was read as. */
export const folderOf = (name: string): Option.Option<DiagramTypeName> =>
  Option.fromUndefinedOr(FOLDER_BY_NAME.get(name))

/** A type's Mermaid reader and writer. */
export const codecOf = (folder: DiagramTypeName): Types.Entry["mermaid"] => Types.byFolder[folder].mermaid

/** A source read as a type, not yet checked: the model as JSON, and what reading it found. */
export interface Resolved {
  readonly folder: DiagramTypeName
  readonly diagram: Diagram.Any
  /** The model in its JSON form, as a store keeps it. */
  readonly input: unknown
  readonly problems: ReadonlyArray<Problem.Problem>
  readonly mermaid: Option.Option<string>
}

/** A model in its JSON form; the model itself where it doesn't encode, which a check then reports. */
export const encodeModel = (diagram: Diagram.Any, model: unknown): unknown =>
  Result.getOrElse(Schema.encodeUnknownResult(diagram.schema)(model), () => model)

/** What a failure says, as problems: those it found, or the budget it went past. */
export const problemsOf = (error: Problem.DiagramError): ReadonlyArray<Problem.Problem> =>
  Match.valueTags(error.reason, {
    Invalid: ({ problems }) => problems,
    Unreadable: ({ problems }) => problems,
    TooLarge: ({ actual, limit, max }) => [
      Problem.make("too-large", "", `${actual} ${limit}, past the budget of ${max}`)
    ]
  })

const LAYOUT_DIRECTION: Record<DiagramDirection, "TB" | "BT" | "LR" | "RL"> = {
  down: "TB",
  up: "BT",
  right: "LR",
  left: "RL"
}

type Simple = Extract<DiagramSource, { readonly _tag: "Simple" }>

/**
 * The tutor's node and edge map as an effect-diagram flowchart. Who made each node is its class, so a look can tell
 * the source's, the tutor's and the learner's apart, and a line against a claim is dotted.
 */
export const simpleFlowchart = ({ direction, edges, label, nodes }: Simple) => ({
  title: label,
  nodes: nodes.map(({ id, madeBy, text }) => ({ id, label: text, class: madeBy })),
  edges: edges.map(({ against, from, to, words }) => ({
    from,
    to,
    ...(words === undefined ? {} : { label: words }),
    ...(against === true ? { line: "dotted", class: "against" } : {})
  })),
  ...(direction === undefined ? {} : { layout: { direction: LAYOUT_DIRECTION[direction] } })
})

const readMermaid = Mermaid.read(Types.all)
const resolved = (read: Resolved): Result.Result<Resolved, ReadonlyArray<Problem.Problem>> => Result.succeed(read)

/** Reads a source as one of the 33 types, or says why it can't be read as any. */
export const resolveSource = (source: DiagramSource): Result.Result<Resolved, ReadonlyArray<Problem.Problem>> =>
  Match.valueTags(source, {
    Model: ({ model, type }) =>
      resolved({ folder: type, diagram: diagramOf(type), input: model, problems: [], mermaid: Option.none() }),
    Simple: (simple) =>
      resolved({
        folder: "flowchart",
        diagram: diagramOf("flowchart"),
        input: simpleFlowchart(simple),
        problems: [],
        mermaid: Option.none()
      }),
    Mermaid: ({ text }) =>
      Result.match(readMermaid(text), {
        onFailure: (error) => Result.fail(problemsOf(error)),
        onSuccess: ({ model, problems, type }) =>
          Option.match(folderOf(type), {
            onNone: () => Result.fail([Problem.make("unsupported", "", `no built-in type is named ${type}`)]),
            onSome: (folder) => {
              const diagram = diagramOf(folder)
              return resolved({
                folder,
                diagram,
                input: encodeModel(diagram, model),
                problems,
                mermaid: Option.some(text)
              })
            }
          })
      })
  })

/** A patch as the tutor's tools carry it: RFC 6902 operations, without effect-diagram's descriptions. */
export const toDiagramPatch = (patch: Patch.Patch): DiagramPatch =>
  patch.map((op) => (op.op === "remove" ? { op: op.op, path: op.path } : { op: op.op, path: op.path, value: op.value }))

/** A problem as the tutor's tools report it: where, what, how bad, and the patch that fixes it. */
export const toDiagramProblem = (problem: Problem.Problem): DiagramProblem => ({
  code: problem.code,
  severity: problem.severity,
  at: problem.at,
  message: problem.message,
  ...(problem.fix === undefined ? {} : { fix: toDiagramPatch(problem.fix) })
})

/** Each problem once, in the order first found. */
export const dedupeProblems = (problems: ReadonlyArray<Problem.Problem>): ReadonlyArray<Problem.Problem> =>
  Arr.dedupeWith(
    problems,
    (a, b) => a.code === b.code && a.severity === b.severity && a.at === b.at && a.message === b.message
  )

/** An error as one line an agent can act on: what and where, then what its fix does. */
export const fixStep = (problem: Problem.Problem): string => {
  const fixes = (problem.fix ?? []).map((op) => op.description ?? `${op.op} ${op.path}`)
  return fixes.length === 0 ? Problem.oneLine(problem) : `${Problem.oneLine(problem)} (fix: ${fixes.join(", ")})`
}
