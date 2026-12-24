import { Array as Arr, Context, Effect, Layer, Predicate, Result } from "effect"
import * as Layers from "@effect-diagram/board/Layers"
import type { TextMetrics } from "@effect-diagram/text/Text"
import { diagramPartKeys, drawDiagramSvg, inspectDiagram, patchDiagram, writeMermaid } from "@tutor/diagram/engine"
import type { DiagramBody, DiagramCheckReport, DiagramPatch, DiagramProblem, DiagramSource } from "@tutor/diagram/types"
import { DiagramRejected } from "@tutor/domain/diagram"
import { guideWith } from "./diagramGuide.ts"
import type { DiagramGuide, GuideDiagram } from "./diagramViews.ts"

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

/** An error as one line an agent can act on: what and where, then the patch that fixes it. */
const fixStep = ({ at, code, fix = [], message }: DiagramProblem): string => {
  const steps = fix.map((op) => `${op.op} ${op.path}${"value" in op ? ` with ${JSON.stringify(op.value)}` : ""}`)
  return `${code} at ${at || "/"}: ${message}${steps.length === 0 ? "" : ` (fix: ${steps.join(", ")})`}`
}

const rejected = ({ problems }: { readonly problems: ReadonlyArray<DiagramProblem> }) =>
  new DiagramRejected({
    problems: Arr.match(
      problems.filter(({ severity }) => severity === "error"),
      { onEmpty: () => ["the diagram doesn't decode as its type"] as const, onNonEmpty: Arr.map(fixStep) }
    )
  })

const titleOf = (model: unknown): string | undefined =>
  Predicate.isObject(model) && typeof model["title"] === "string" ? model["title"] : undefined

/**
 * The tutor's diagram engine over what a learner's store keeps: sources checked into bodies, bodies patched and
 * checked again, and drawn. Text is measured with the bundled face, so every host draws the same scene.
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
      const measured = Effect.provideContext(yield* Effect.context<TextMetrics>())

      const check = Effect.fn("DiagramEngine.check")(function* (source: DiagramSource, title?: string) {
        const { model, report } = yield* inspectDiagram(source, { title })
        const { ok, outline, type } = report
        if (!ok || type === null) return { report, body: Result.fail(rejected(report)) }
        const body: DiagramBody = {
          version: 3,
          type,
          title: titleOf(model) ?? `${type} diagram`,
          model,
          outline,
          ...(source._tag === "Simple" ? { signals: source.signals } : {}),
          ...(source._tag === "Mermaid" ? { mermaid: source.text } : {})
        }
        return { report, body: Result.succeed(body) }
      }, measured)

      const revise = Effect.fn("DiagramEngine.revise")(function* (body: DiagramBody, patch: DiagramPatch) {
        const { type } = body
        const { model, report, undo } = yield* Effect.mapError(patchDiagram(type, body.model, patch), rejected)
        if (!report.ok) return yield* rejected(report)
        const next: DiagramBody = {
          ...body,
          title: titleOf(model) ?? body.title,
          model,
          outline: report.outline,
          // Mermaid kept with a body is the body's own, written again from the patched model.
          ...(body.mermaid === undefined ? {} : { mermaid: writeMermaid(type, model) })
        }
        return { body: next, undo, warnings: report.problems }
      }, measured)

      return DiagramEngine.of({
        check,
        revise,
        svg: ({ model, type }) => measured(drawDiagramSvg(type, model)),
        partKeys: ({ model, type }) => measured(diagramPartKeys(type, model)),
        guide: guideWith
      })
    })
  ).pipe(Layer.provide(Layers.headless))
}
