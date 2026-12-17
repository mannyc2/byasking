import * as Diagram from "@effect-diagram/core/Diagram"
import * as Layout from "@effect-diagram/layout/Layout"
import * as Scene from "@effect-diagram/scene/Scene"
import type * as Solver from "@effect-diagram/scene/Solver"
import * as Text from "@effect-diagram/text/Text"
import { Flowchart } from "@effect-diagram/types/types/flowchart"
import { Effect, Layer, Schema } from "effect"
import { Query } from "effect/ui"
import { flowchartOf, PictureInput, type PictureInput as Input } from "./picture.ts"

/** Each form of a picture from the width it takes over, as `Responsive` switches them. */
export const PictureForms = Schema.Array(Schema.Struct({ from: Schema.Number, scene: Scene.Schema }))
export type PictureForms = typeof PictureForms.Type

/** The narrowest and widest stage the picture is drawn for. */
const MIN = 280
const MAX = 960

/**
 * Draws one picture with effect-diagram: the flowchart at each width where its form changes, laid out by the
 * built-in engines and measured with the built-in face. Pure, so a picture drawn once is kept as long as the page.
 */
export const drawPicture = (input: Input) =>
  Diagram.responsive(Flowchart, flowchartOf(input), { min: MIN, max: MAX }).pipe(
    Effect.map((forms) => forms.map(({ from, drawn }) => ({ from, scene: drawn.scene }))),
    Effect.withSpan("tutor/web/drawPicture")
  )

/** The measure and the layout engines a drawing asks for: no platform, so the same layer serves tests. */
export const drawingLayer = Layer.mergeAll(Text.layerBuiltin, Layout.layerBuiltins)

export class SessionPicture extends Query.Service<SessionPicture>()("tutor/web/SessionPicture", {
  args: PictureInput.fields,
  success: PictureForms,
  staleTime: "1 hour"
}) {
  static readonly layer = this.toLayer(Effect.gen(function*() {
    const context = yield* Effect.context<Text.TextMetrics | Solver.Solver>()
    return (input) => drawPicture(input).pipe(Effect.provide(context))
  })).pipe(Layer.provide(drawingLayer))
}
