/**
 * One way in to every diagram: a native model of any of the 33 types, Mermaid text, or the tutor's compact nodes and
 * edges, checked, patched and drawn in the tutor's look. Nothing here throws: what can't be read or drawn is a
 * `DiagramRefused` with the problems found, each carrying the patch that fixes it where the engine knows one.
 *
 * A model goes in and comes out as JSON, the form a store and the wire keep. Drawing needs `Text.TextMetrics`;
 * `Layers.headless` from `@effect-diagram/board/Layers` gives it without a browser or a font file.
 */
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Mermaid from "@effect-diagram/core/Mermaid"
import * as Part from "@effect-diagram/doc/Part"
import * as Patch from "@effect-diagram/doc/Patch"
import * as Problem from "@effect-diagram/doc/Problem"
import * as Svg from "@effect-diagram/render/Svg"
import type * as Look from "@effect-diagram/scene/Look"
import * as Scene from "@effect-diagram/scene/Scene"
import type { TextMetrics } from "@effect-diagram/text/Text"
import * as Types from "@effect-diagram/types/Types"
import { layout } from "@tutor/design-system/tokens"
import { Effect, Option, Predicate, Result, Schema } from "effect"
import { tutorLook } from "./look.ts"
import { outlineOf } from "./outline.ts"
import { fromEnginePatch, toEnginePatch } from "./patch.ts"
import { DiagramRefused, refusedBy, refusedFor, toProblems } from "./problem.ts"
import { simpleToFlowchart } from "./simple.ts"
import type {
  DiagramCheckReport,
  DiagramOutlineLine,
  DiagramPatch,
  DiagramProblem,
  DiagramSource,
  DiagramTypeName
} from "./types.ts"

/** Any of the engine's types, its model known only once checked. */
export type AnyDiagram = Diagram.Diagram<unknown, unknown>

const codecOf = (type: DiagramTypeName): Mermaid.Codec<unknown> => {
  const entry: Types.Entry = Types.byFolder[type]
  return entry.mermaid
}

/** One of the 33 built-in types. */
export const resolveDiagramType = (type: DiagramTypeName): AnyDiagram => codecOf(type).diagram

/** Each type by the name a model and Mermaid give it, which isn't always its folder's: `quadrantChart`, `gitGraph`. */
const FOLDER_OF: ReadonlyMap<string, DiagramTypeName> = new Map(
  Types.folders.map((folder) => [resolveDiagramType(folder).name, folder])
)

/** The type a name means, by its folder (`quadrant`) or by the engine's own name for it (`quadrantChart`). */
export const diagramTypeNamed = (name: string): Option.Option<DiagramTypeName> =>
  Types.isFolder(name) ? Option.some(name) : Option.fromUndefinedOr(FOLDER_OF.get(name))

/** A diagram read and sound, with the model decoded for the engine. */
export interface ParsedDiagram {
  readonly type: DiagramTypeName
  readonly diagram: AnyDiagram
  readonly model: unknown
  readonly outline: ReadonlyArray<DiagramOutlineLine>
  /** What Mermaid text said that its model doesn't keep. Empty for a model. */
  readonly problems: ReadonlyArray<DiagramProblem>
}

const readMermaid = Mermaid.read(Types.all)

/** A source as a type and the model to check; only Mermaid text can fail this early. */
const readSource = (
  source: DiagramSource
): Result.Result<
  { readonly type: DiagramTypeName; readonly input: unknown; readonly problems: ReadonlyArray<Problem.Problem> },
  DiagramRefused
> => {
  if (source._tag === "Model") return Result.succeed({ type: source.type, input: source.model, problems: [] })
  if (source._tag === "Simple") {
    return Result.succeed({ type: "flowchart", input: simpleToFlowchart(source), problems: [] })
  }
  const read = readMermaid(source.text)
  if (Result.isFailure(read)) return Result.fail(refusedBy(null)(read.failure))
  return Option.match(diagramTypeNamed(read.success.type), {
    onNone: () => Result.fail(refusedFor(null, "unknown-type", "", `${read.success.type} is not a type drawn here`)),
    onSome: (type) =>
      Result.succeed({ type, input: encodeModel(type, read.success.model), problems: read.success.problems })
  })
}

/** A decoded model as the JSON a store and the wire keep. */
export const encodeModel = (type: DiagramTypeName, model: unknown): unknown =>
  Result.getOrElse(Schema.encodeUnknownResult(resolveDiagramType(type).schema)(model), () => model)

/** A model's JSON, checked and decoded. */
export const decodeModel = (type: DiagramTypeName, input: unknown): Result.Result<unknown, DiagramRefused> =>
  Result.mapError(Diagram.check(resolveDiagramType(type), input), refusedBy(type))

/** Reads a diagram and checks it: the decoded model and its outline, or a refusal with every problem. */
export const parseDiagramSource = (source: DiagramSource): Result.Result<ParsedDiagram, DiagramRefused> =>
  Result.flatMap(readSource(source), ({ input, problems, type }) =>
    Result.map(decodeModel(type, input), (model) => {
      const diagram = resolveDiagramType(type)
      return { type, diagram, model, outline: outlineOf(diagram, model), problems: toProblems(problems) }
    })
  )

export interface DiagramDrawOptions {
  /** The room in CSS px: the diagram takes the form that fits it. The look's reading width unless given. */
  readonly width?: number | undefined
  /** `tutorLook` unless given. */
  readonly look?: Look.Look | undefined
}

const drawOptions = ({ look, width }: DiagramDrawOptions) => ({
  look: look ?? tutorLook,
  ...(width === undefined ? {} : { width })
})

/** A diagram checked: what was found, and its model's JSON, mended as far as certain fixes go. */
export interface CheckedDiagram {
  /** Undefined when the text names no type. */
  readonly model: unknown
  readonly report: DiagramCheckReport
}

export interface DiagramCheckOptions extends DiagramDrawOptions {
  /** The diagram's title, over the source's own. */
  readonly title?: string | undefined
}

/**
 * Everything the engine finds in a diagram: its model's problems, then its drawing's (words that overlap, a label cut
 * short). A model with errors is also mended as far as certain fixes go, and the report carries what that left. For a
 * compact diagram the problems' paths, and the patches that fix them, address the flowchart it becomes.
 */
export const inspectDiagram = (
  source: DiagramSource,
  { title, ...options }: DiagramCheckOptions = {}
): Effect.Effect<CheckedDiagram, never, TextMetrics> =>
  Effect.gen(function* () {
    const read = readSource(source)
    if (Result.isFailure(read)) {
      const { problems } = read.failure
      const report = { ok: false, type: null, problems, outline: [], summary: summaryOf("The text", problems) }
      return { model: undefined, report }
    }
    const { problems: said, type } = read.success
    const written = read.success.input
    const input = title !== undefined && Predicate.isObject(written) ? { ...written, title } : written
    const diagram = resolveDiagramType(type)
    const found = Diagram.problems(diagram, input)
    const { applied, model } = Diagram.salvage(diagram, input)
    const sound = !found.some(Problem.isError)
    const drawn = sound ? yield* Diagram.drawTotal(diagram, model, drawOptions(options)) : undefined
    const problems = toProblems([...said, ...found, ...(drawn?.problems ?? [])])
    const mended = encodeModel(type, model)
    const report = {
      ok: !problems.some(({ severity }) => severity === "error"),
      type,
      problems,
      outline: outlineOf(diagram, model),
      summary: summaryOf(`The ${type} diagram`, problems),
      ...(sound && applied.length === 0 ? {} : { salvaged: mended })
    }
    return { model: mended, report }
  })

/** What `inspectDiagram` finds, for whoever sent the diagram. */
export const checkDiagram = (
  source: DiagramSource,
  options?: DiagramDrawOptions
): Effect.Effect<DiagramCheckReport, never, TextMetrics> =>
  Effect.map(inspectDiagram(source, options), ({ report }) => report)

const counted = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`

/** What a check found, in a sentence or two an agent can act on. */
const summaryOf = (subject: string, problems: ReadonlyArray<DiagramProblem>): string => {
  const errors = problems.filter(({ severity }) => severity === "error")
  const warnings = problems.filter(({ severity }) => severity === "warning")
  const first = errors[0] ?? warnings[0]
  if (first === undefined) return `${subject} has no problems.`
  const counts = [
    ...(errors.length === 0 ? [] : [counted(errors.length, "error")]),
    ...(warnings.length === 0 ? [] : [counted(warnings.length, "warning")])
  ].join(" and ")
  return `${subject} has ${counts}. First${first.at === "" ? "" : `, at ${first.at}`}: ${first.message}`
}

/** A diagram after a patch, checked again, and the patch that takes it back. */
export interface PatchedDiagram extends CheckedDiagram {
  readonly undo: DiagramPatch
}

/** Applies a patch to a model's JSON, whole or not at all. Paths name parts by id (`/nodes/a/label`) or by index. */
export const patchDiagram = (
  type: DiagramTypeName,
  model: unknown,
  patch: DiagramPatch
): Effect.Effect<PatchedDiagram, DiagramRefused, TextMetrics> =>
  Effect.gen(function* () {
    const diagram = resolveDiagramType(type)
    const before = yield* Effect.fromResult(decodeModel(type, model))
    const ops = yield* Effect.fromResult(
      Result.mapError(toEnginePatch(diagram, encodeModel(type, before), patch), ({ at, message }) =>
        refusedFor(type, "patch-failed", at, message)
      )
    )
    const engine = <A>(made: Result.Result<A, Problem.DiagramError>) =>
      Effect.fromResult(Result.mapError(made, refusedBy(type)))
    const next = yield* engine(Patch.apply(diagram)(before, ops))
    const undo = yield* engine(Patch.invert(diagram)(before, ops))
    const checked = yield* inspectDiagram({ _tag: "Model", type, model: encodeModel(type, next) })
    return { ...checked, undo: fromEnginePatch(undo) }
  })

/** A kept model, mended as far as certain fixes go: it may have been stored before the engine read it as it does now. */
const keptModel = (type: DiagramTypeName, model: unknown): unknown =>
  Diagram.salvage(resolveDiagramType(type), model).model

/** A kept model's JSON as Mermaid text. */
export const writeMermaid = (type: DiagramTypeName, model: unknown): string =>
  Mermaid.write(codecOf(type))(keptModel(type, model)).text

/** A kept model's drawing, whatever has become of it: one that can't be drawn is a scene that says why. */
const drawKept = (
  type: DiagramTypeName,
  model: unknown,
  options: DiagramDrawOptions = {}
): Effect.Effect<Scene.Scene, never, TextMetrics> =>
  Effect.map(
    Diagram.drawTotal(resolveDiagramType(type), keptModel(type, model), drawOptions(options)),
    ({ scene }) => scene
  )

export interface DiagramSvgOptions extends DiagramDrawOptions {
  /** One scheme's colours, or both behind the reader's own setting. */
  readonly scheme?: Look.Scheme | undefined
}

/** A kept model as SVG text, its title and description inside for a screen reader. */
export const drawDiagramSvg = (
  type: DiagramTypeName,
  model: unknown,
  { scheme, ...options }: DiagramSvgOptions = {}
): Effect.Effect<string, never, TextMetrics> =>
  Effect.map(drawKept(type, model, options), (scene) => Svg.write(scene, { scheme }))

/** The keys of the parts a kept model holds and its drawing shows, such as `nodes/a` and `edges/a->b`. */
export const diagramPartKeys = (
  type: DiagramTypeName,
  model: unknown
): Effect.Effect<ReadonlySet<string>, never, TextMetrics> =>
  Effect.map(drawKept(type, model), (scene) => {
    const held = resolveDiagramType(type).collections.flatMap((collection) =>
      Part.keyed(model, collection).map(([id]) => Part.key({ collection: collection.key, id }))
    )
    return new Set([...held, ...Scene.parts(scene).map(({ part }) => part)])
  })

/** A diagram drawn for one range of widths. */
export interface DiagramForm {
  /** The least width, in px, the form is for. */
  readonly from: number
  readonly scene: Scene.Scene
}

export interface DiagramFormsOptions extends Omit<DiagramDrawOptions, "width"> {
  /** The narrowest and the widest room to draw for: a phone's and the app's page unless given. */
  readonly min?: number | undefined
  readonly max?: number | undefined
}

/** Every form a diagram takes between two widths, narrowest first, so a page can switch between them as it resizes. */
export const drawDiagramResponsive = (
  source: DiagramSource,
  { look, max = layout.pageMax, min = 320 }: DiagramFormsOptions = {}
): Effect.Effect<ReadonlyArray<DiagramForm>, DiagramRefused, TextMetrics> =>
  Effect.gen(function* () {
    const { diagram, model } = yield* Effect.fromResult(parseDiagramSource(source))
    const forms = yield* Diagram.responsive(diagram, model, { min, max, look: look ?? tutorLook })
    return forms.map(({ drawn, from }) => ({ from, scene: drawn.scene }))
  })
