import { Array as Arr, Context, Effect, Layer, Option, Result } from "effect"
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Mermaid from "@effect-diagram/core/Mermaid"
import * as Part from "@effect-diagram/doc/Part"
import * as Problem from "@effect-diagram/doc/Problem"
import * as Layers from "@effect-diagram/board/Layers"
import * as Svg from "@effect-diagram/render/Svg"
import * as Scene from "@effect-diagram/scene/Scene"
import type * as Text from "@effect-diagram/text/Text"
import { DiagramRejected } from "@tutor/domain/diagram"
import type {
  DiagramBody,
  DiagramCheckReport,
  DiagramOutlineLine,
  DiagramPatch,
  DiagramProblem,
  DiagramSource
} from "@tutor/diagram/types"
import { applyPatch, undoOf } from "./diagramPatch.ts"
import { guideWith } from "./diagramGuide.ts"
import type { DiagramGuide, GuideDiagram } from "./diagramViews.ts"
import {
  codecOf,
  dedupeProblems,
  diagramOf,
  encodeModel,
  fixStep,
  problemsOf,
  resolveSource,
  toDiagramPatch,
  toDiagramProblem
} from "./diagramSource.ts"

/** A source checked: the report for whoever sent it, and the body to store, or why none can be. */
export interface Checked {
  readonly report: DiagramCheckReport
  readonly body: Result.Result<DiagramBody, DiagramRejected>
}

/** A stored body moved on by a patch: the next body, the patch that takes it back, and what is still worth fixing. */
export interface Revised {
  readonly body: DiagramBody
  readonly undo: DiagramPatch
  readonly warnings: ReadonlyArray<DiagramProblem>
}

/** A model drawn: what the drawing found, its outline, and its scene. */
interface Looked {
  readonly problems: ReadonlyArray<Problem.Problem>
  readonly outline: ReadonlyArray<DiagramOutlineLine>
  readonly scene: Scene.Scene
}

/** The accessible outline: the drawing's description, then each labelled part in the order it is drawn. */
const outlineOf = (description: string, scene: Scene.Scene): ReadonlyArray<DiagramOutlineLine> => [
  { text: description, depth: 0 },
  ...Arr.dedupeWith(Scene.parts(scene), (a, b) => a.part === b.part).flatMap(({ label, role }) =>
    label.trim() === "" ? [] : [{ text: `${label} (${role})`, depth: 1 }]
  )
]

const errorsIn = (problems: ReadonlyArray<Problem.Problem>) => problems.filter(Problem.isError)
const rejected = (problems: ReadonlyArray<Problem.Problem>) =>
  new DiagramRejected({
    problems: Arr.match(errorsIn(problems).map(fixStep), {
      onEmpty: () => ["the diagram doesn't decode as its type"] as const,
      onNonEmpty: (steps) => steps
    })
  })

const titleOf = (model: unknown): Option.Option<string> =>
  typeof model === "object" && model !== null && "title" in model && typeof model.title === "string"
    ? Option.some(model.title)
    : Option.none()

/**
 * effect-diagram 3, as the tutor uses it: sources checked with their fixes, stored bodies patched and checked again,
 * drawings as SVG and outlines, and the guide to the 33 types. Text is measured with the bundled face, so every
 * host draws the same scene.
 */
export class DiagramEngine extends Context.Service<
  DiagramEngine,
  {
    readonly check: (source: DiagramSource, title?: string) => Effect.Effect<Checked>
    readonly revise: (body: DiagramBody, patch: DiagramPatch) => Effect.Effect<Revised, DiagramRejected>
    readonly svg: (body: DiagramBody) => Effect.Effect<string>
    /** The keys of the parts a body holds and draws, such as `nodes/a` and `edges/a->b`. */
    readonly partKeys: (body: DiagramBody) => Effect.Effect<ReadonlySet<string>>
    readonly guide: (input: GuideDiagram) => Effect.Effect<DiagramGuide>
  }
>()("@tutor/core/capabilities/diagramEngine") {
  static readonly layer = Layer.effect(
    DiagramEngine,
    Effect.gen(function* () {
      const services = yield* Effect.context<Text.TextMetrics | Text.Fonts>()

      /** Draws a model; a drawing that can't be made is an error at the root, not a crash. */
      const look = (diagram: Diagram.Any, model: unknown): Effect.Effect<Looked> =>
        Diagram.draw(diagram, model).pipe(
          Effect.map(({ problems, scene }) => ({
            problems,
            scene,
            outline: outlineOf(scene.description || Diagram.describe(diagram, model), scene)
          })),
          Effect.catch((error) =>
            Effect.succeed({
              problems: [Problem.make("omitted", "", `it can't be drawn: ${error.message}`, { severity: "error" })],
              scene: Scene.empty(0, 0),
              outline: [{ text: Diagram.describe(diagram, model), depth: 0 }]
            })
          ),
          Effect.provideContext(services)
        )

      const decoded = (body: DiagramBody) => {
        const diagram = diagramOf(body.type)
        return { diagram, model: Diagram.check(diagram, body.model) }
      }

      const check = Effect.fn("DiagramEngine.check")(function* (source: DiagramSource, title?: string) {
        const read = resolveSource(source)
        if (Result.isFailure(read)) {
          const problems = read.failure
          const report = { ok: false, type: null, problems: problems.map(toDiagramProblem), outline: [] }
          return { report: { ...report, summary: Problem.summary(problems) }, body: Result.fail(rejected(problems)) }
        }
        const { diagram, folder } = read.success
        const raw = read.success.input
        const input =
          title !== undefined && typeof raw === "object" && raw !== null && !Array.isArray(raw)
            ? { ...raw, title }
            : raw
        const checked = Diagram.check(diagram, input)
        const model: unknown = Result.getOrElse(checked, (): unknown => Diagram.salvage(diagram, input).model)
        const drawn = yield* look(diagram, model)
        const problems = dedupeProblems([
          ...read.success.problems,
          ...Diagram.problems(diagram, input),
          ...drawn.problems
        ])
        const ok = Result.isSuccess(checked) && errorsIn(problems).length === 0
        const encoded = encodeModel(diagram, model)
        const report: DiagramCheckReport = {
          ok,
          type: folder,
          problems: problems.map(toDiagramProblem),
          outline: drawn.outline,
          summary: `${folder}: ${Problem.summary(problems)}`,
          ...(ok ? {} : { salvaged: encoded })
        }
        const body: DiagramBody = {
          version: 3,
          type: folder,
          title: Option.getOrElse(titleOf(model), () =>
            source._tag === "Simple" ? source.label : `${folder} diagram`
          ),
          model: encoded,
          outline: drawn.outline,
          ...(source._tag === "Simple" ? { signals: source.signals } : {}),
          ...Option.match(read.success.mermaid, { onNone: () => ({}), onSome: (mermaid) => ({ mermaid }) })
        }
        return { report, body: ok ? Result.succeed(body) : Result.fail(rejected(problems)) }
      })

      const revise = Effect.fn("DiagramEngine.revise")(function* (body: DiagramBody, patch: DiagramPatch) {
        const { diagram, model } = decoded(body)
        if (Result.isFailure(model)) return yield* rejected(problemsOf(model.failure))
        const applied = applyPatch(diagram, model.success, patch)
        if (Result.isFailure(applied)) return yield* rejected(applied.failure)
        const undo = undoOf(diagram, model.success, applied.success)
        if (Result.isFailure(undo)) return yield* rejected(undo.failure)
        const after = applied.success.model
        const drawn = yield* look(diagram, after)
        const problems = dedupeProblems([...Diagram.problems(diagram, encodeModel(diagram, after)), ...drawn.problems])
        if (errorsIn(problems).length > 0) return yield* rejected(problems)
        const next: DiagramBody = {
          ...body,
          title: Option.getOrElse(titleOf(after), () => body.title),
          model: encodeModel(diagram, after),
          outline: drawn.outline,
          // Mermaid kept with a body is the body's own, written again from the patched model.
          ...(body.mermaid === undefined ? {} : { mermaid: Mermaid.write(codecOf(body.type))(after).text })
        }
        return { body: next, undo: toDiagramPatch(undo.success), warnings: problems.map(toDiagramProblem) }
      })

      /** A stored body drawn; one that no longer decodes is drawn from what can be salvaged. */
      const drawStored = (body: DiagramBody) => {
        const { diagram, model } = decoded(body)
        return look(
          diagram,
          Result.getOrElse(model, (): unknown => Diagram.salvage(diagram, body.model).model)
        )
      }

      const svg = Effect.fn("DiagramEngine.svg")(function* (body: DiagramBody) {
        return Svg.write((yield* drawStored(body)).scene)
      })

      const partKeys = Effect.fn("DiagramEngine.partKeys")(function* (body: DiagramBody) {
        const keyed = diagramOf(body.type).collections.flatMap((collection) =>
          Part.keyed(body.model, collection).map(([key]) => `${collection.key}/${key}`)
        )
        const drawn = Scene.parts((yield* drawStored(body)).scene).map(({ part }) => part)
        return new Set([...keyed, ...drawn])
      })

      return DiagramEngine.of({ check, revise, svg, partKeys, guide: guideWith })
    })
  ).pipe(Layer.provide(Layers.headless))
}
