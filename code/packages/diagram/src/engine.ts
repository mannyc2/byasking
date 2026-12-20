/**
 * One way in to every diagram: a native model of any of the 33 types, Mermaid text, or the tutor's compact nodes and
 * edges, checked, patched, compared and drawn in the tutor's look. Nothing here throws: what can't be read or drawn is
 * a `DiagramRefused` with the problems found, each carrying the patch that fixes it where the engine knows one.
 *
 * A model goes in and comes out as JSON, the form a store and the wire keep. Drawing needs `Text.TextMetrics`;
 * `Layers.headless` from `@effect-diagram/board/Layers` gives it without a browser or a font file.
 */
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Mermaid from "@effect-diagram/core/Mermaid"
import * as Patch from "@effect-diagram/doc/Patch"
import * as Problem from "@effect-diagram/doc/Problem"
import * as Svg from "@effect-diagram/render/Svg"
import type * as Look from "@effect-diagram/scene/Look"
import type * as Scene from "@effect-diagram/scene/Scene"
import type { LayoutError } from "@effect-diagram/scene/Solver"
import type { TextMetrics } from "@effect-diagram/text/Text"
import * as Types from "@effect-diagram/types/Types"
import { layout } from "@tutor/design-system/tokens"
import { Effect, Option, Result, Schema } from "effect"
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

/** A drawing that failed, as a refusal: the model was sound, so its shape or size is what the engine can't lay out. */
export const refusedDraw =
  (type: DiagramTypeName) =>
  (error: Diagram.DrawError | LayoutError): DiagramRefused =>
    refusedFor(type, "not-drawn", "", `it can't be drawn (${error.reason}): ${error.detail ?? "no layout fits it"}`)

/**
 * Everything the engine finds in a diagram: its model's problems, then its drawing's (words that overlap, a label cut
 * short). A model with errors is also mended as far as certain fixes go, and the report carries what that left. For a
 * compact diagram the problems' paths, and the patches that fix them, address the flowchart it becomes.
 */
export const checkDiagram = (
  source: DiagramSource,
  options: DiagramDrawOptions = {}
): Effect.Effect<DiagramCheckReport, never, TextMetrics> =>
  Effect.gen(function* () {
    const read = readSource(source)
    if (Result.isFailure(read)) {
      const { problems } = read.failure
      return { ok: false, type: null, problems, outline: [], summary: summaryOf("The text", problems) }
    }
    const { input, problems: said, type } = read.success
    const diagram = resolveDiagramType(type)
    const found = Diagram.problems(diagram, input)
    const { applied, model } = Diagram.salvage(diagram, input)
    const sound = !found.some(Problem.isError)
    const drawn = sound ? yield* Diagram.drawTotal(diagram, model, drawOptions(options)) : undefined
    const problems = toProblems([...said, ...found, ...(drawn?.problems ?? [])])
    return {
      ok: !problems.some(({ severity }) => severity === "error"),
      type,
      problems,
      outline: outlineOf(diagram, model),
      summary: summaryOf(`The ${type} diagram`, problems),
      ...(sound && applied.length === 0 ? {} : { salvaged: encodeModel(type, model) })
    }
  })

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

/** A model after a patch, the patch that takes it back, and what checking the result found. */
export interface PatchedDiagram {
  readonly model: unknown
  readonly undo: DiagramPatch
  readonly report: DiagramCheckReport
}

/** Applies a patch to a model's JSON, whole or not at all. Paths name parts by id (`/nodes/a/label`) or by index. */
export const patchDiagram = (
  type: DiagramTypeName,
  model: unknown,
  patch: DiagramPatch,
  options?: DiagramDrawOptions
): Effect.Effect<PatchedDiagram, DiagramRefused, TextMetrics> =>
  Effect.gen(function* () {
    const diagram = resolveDiagramType(type)
    const before = yield* Effect.fromResult(decodeModel(type, model))
    const { next, ops } = yield* Effect.fromResult(applyPatch(type, before, patch))
    const undo = yield* Effect.fromResult(Result.mapError(Patch.invert(diagram)(before, ops), refusedBy(type)))
    const after = encodeModel(type, next)
    const report = yield* checkDiagram({ _tag: "Model", type, model: after }, options)
    return { model: after, undo: fromEnginePatch(undo), report }
  })

/** A wire patch as the engine's own, read against a decoded model. */
export const enginePatchFor = (
  type: DiagramTypeName,
  model: unknown,
  patch: DiagramPatch
): Result.Result<Patch.Patch, DiagramRefused> =>
  Result.mapError(toEnginePatch(resolveDiagramType(type), encodeModel(type, model), patch), ({ at, message }) =>
    refusedFor(type, "patch-failed", at, message)
  )

/** A wire patch applied to a decoded model: the engine's patch, and the model it leaves, checked. */
export const applyPatch = (
  type: DiagramTypeName,
  model: unknown,
  patch: DiagramPatch
): Result.Result<{ readonly ops: Patch.Patch; readonly next: unknown }, DiagramRefused> =>
  Result.flatMap(enginePatchFor(type, model, patch), (ops) =>
    Patch.apply(resolveDiagramType(type))(model, ops).pipe(
      Result.map((next) => ({ ops, next })),
      Result.mapError(refusedBy(type))
    )
  )

/** The patch that turns one model into another, part by part: a part that moved or changed is not removed and added. */
export const diffDiagrams = (
  type: DiagramTypeName,
  before: unknown,
  after: unknown
): Result.Result<DiagramPatch, DiagramRefused> =>
  Result.flatMap(decodeModel(type, before), (from) =>
    Result.map(decodeModel(type, after), (to) => fromEnginePatch(Patch.diff(resolveDiagramType(type))(from, to)))
  )

export interface DiagramSvgOptions extends DiagramDrawOptions {
  /** One scheme's colours, or both behind the reader's own setting. */
  readonly scheme?: Look.Scheme | undefined
  /** The width attribute: the drawing's own (`natural`), all the room there is (`fill`), or none. */
  readonly size?: Svg.Options["size"]
}

/** A diagram as SVG text, its title and description inside for a screen reader. */
export const drawDiagramSvg = (
  source: DiagramSource,
  { scheme, size, ...options }: DiagramSvgOptions = {}
): Effect.Effect<string, DiagramRefused, TextMetrics> =>
  Effect.gen(function* () {
    const { diagram, model, type } = yield* Effect.fromResult(parseDiagramSource(source))
    const { scene } = yield* Effect.mapError(Diagram.draw(diagram, model, drawOptions(options)), refusedDraw(type))
    return Svg.write(scene, { scheme, size })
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
