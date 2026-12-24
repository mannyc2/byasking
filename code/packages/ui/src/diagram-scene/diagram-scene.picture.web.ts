/**
 * A diagram drawn by effect-diagram, as a component. The effect that draws it runs in an atom, so the same drawing is
 * made once however often the stage around it renders.
 */
import { DiagramView, Responsive } from "@effect-diagram/board/ui"
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Kernel from "@effect-diagram/doc/Kernel"
import type * as Scene from "@effect-diagram/scene/Scene"
import * as Text from "@effect-diagram/text/Text"
import { Skeleton } from "@tutor/design-system/web"
import { Effect, Schema } from "effect"
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity"
import { Component, UiAtom, type View } from "effect/ui"
import { Html } from "effect/ui/html"
import { DiagramModel } from "../session-shell/beat.logic.ts"
import { DIAGRAM_HEIGHT, diagramDrawing, type Drawing } from "./diagram-scene.logic.ts"
import { stagedLook } from "./diagram-scene.look.logic.ts"
import { GraphOrWords } from "./diagram-scene.words.web.ts"

/** A drawing for boxes from one width up. */
export interface PictureForm {
  readonly from: number
  readonly scene: Scene.Scene
}

/** The widths a diagram is drawn for, in px: a phone's stage, a message in a chat, and a page. It re-forms, never shrinks. */
const WIDTHS = [280, 480, 720] as const

/**
 * A lesson's diagram takes a few ms, so it's drawn in one go and is there on the first render, on a server too. The
 * parts and the source stay capped as they are by default.
 */
const IN_ONE_GO: Kernel.Limits = { sliceMs: 1000, maxParts: 2000, maxSource: 200_000 }

const sameScene = (a: Scene.Scene, b: Scene.Scene) =>
  a.fit.form === b.fit.form && a.width === b.width && a.height === b.height

/** The forms of one model. Drawing fails as `Diagram.draw` does, so the caller can fall back to words. */
export const drawForms = <M>(type: Diagram.Drawable<M>, model: M, drawing: Drawing) => {
  const look = stagedLook(drawing)
  return Effect.forEach(
    WIDTHS,
    (width) =>
      Effect.map(Diagram.draw(type, model, { look, width }), ({ scene }): PictureForm => ({ from: width, scene })),
    { concurrency: 1 }
  ).pipe(
    Effect.map((forms) =>
      forms.filter(({ scene }, i) => {
        const narrower = forms[i - 1]
        return narrower === undefined || !sameScene(narrower.scene, scene)
      })
    )
  )
}

/**
 * What the library leaves to its page. A drawing is as dark as the page: it follows `data-theme="dark"` by itself, but
 * not `"system"` (decision 4), and our tokens set `color-scheme` for both. The zoom's buttons come with no style.
 *
 * Selected is an ink ring (decision 18). A board's own is dashed, which means the learner's own (decision 19). In a
 * drawing it's a filter, the only one our look has, and Chrome gets that wrong when the same drawing for another width
 * is hidden on the page: both have its id.
 */
const PAGE_STYLE = [
  ".c-diag-board .ed-root,.c-diag-board .ed-board{color-scheme:inherit!important}",
  ".c-diag-board .ed-root{display:block;margin-inline:auto}",
  ".c-diag-board .ed-root g[filter]{filter:none}",
  ".c-diag-board .ed-root g[filter]>[data-mark]{outline:2px solid var(--n-text);outline-offset:3px}",
  '.c-diag-board .ed-root rect[fill="none"][rx="6"]:not([data-mark])' +
    "{stroke:var(--n-text)!important;stroke-dasharray:none!important}",
  ".c-diag-board .ed-zoom-hud{display:flex;align-items:center;gap:var(--sp-2);padding:var(--sp-2);font:var(--t-label)}",
  ".c-diag-board .ed-zoom-hud output{min-width:5ch;text-align:center}",
  ".c-diag-board .ed-zoom-hud button{min-width:32px;min-height:32px;padding:0 var(--sp-2);font:inherit;cursor:pointer;" +
    "color:var(--n-text);background:var(--n-surface);border:1px solid var(--n-line-strong);border-radius:var(--r-1)}"
].join("")

/** The stage's surface, as tall as its drawing. One that can't fit, such as a long message, scrolls here and not the page. */
export const Frame = <M>(h: Html.H<M>, content: View.Content<M, never>) =>
  h.div
    .class("c-diag-board")
    .style({ overflowX: "auto", minHeight: "0", background: "var(--n-surface)", borderRadius: "var(--r-3)" })
    .children(h.el("style").children(PAGE_STYLE), content)

const PictureProps = Schema.Struct({
  label: Schema.String,
  diagram: DiagramModel,
  state: Schema.optionalKey(Schema.Literals(["resting", "focusing", "answering", "replaying", "held"])),
  selectedId: Schema.optionalKey(Schema.String)
})

/** What a parent needs to know of a picture. Inferred in full, the type is more than `tsc` will expand. */
export type PictureComponent = Component.Mountable<typeof PictureProps.Type, never>

/** A component that shows what `draw` makes of a diagram, or our own graph when it can't. Nothing on it can be pressed. */
export const pictureOf = <E>(
  name: string,
  draw: (drawing: Drawing) => Effect.Effect<ReadonlyArray<PictureForm>, E, Text.TextMetrics>
): PictureComponent => {
  const drawn = Atom.family((drawing: Drawing) =>
    Atom.make(
      draw(drawing).pipe(
        Effect.provideService(Kernel.Budget, IN_ONE_GO),
        Effect.provideService(Text.TextMetrics, Text.metricsBuiltin)
      )
    )
  )
  return Html.component({
    name,
    props: PictureProps,
    model: Schema.Null,
    message: Schema.Never,
    reads: {
      forms: {
        provider: UiAtom.family(drawn, { name: `@tutor/ui/diagram-scene/${name}` }),
        select: (_model, props) => diagramDrawing(props.diagram, props)
      }
    }
  })
    .make({
      init: () => null,
      update: ($) => $.model,
      view: (h) => {
        const { diagram, label, ...stage } = h.props
        return AsyncResult.match(h.reads.forms, {
          onInitial: (): View.Content<never, never> => Skeleton(h, { height: DIAGRAM_HEIGHT }),
          onFailure: () => GraphOrWords(h, diagram, { ...stage, key: name }),
          onSuccess: ({ value: forms }) => {
            const options = { label, scheme: "attribute" } as const
            const [only, ...wider] = forms
            return Frame(
              h,
              only !== undefined && wider.length === 0
                ? DiagramView(h, only.scene, options)
                : Responsive(h, forms, options)
            )
          }
        })
      }
    })
    .pipe(Component.provide(AtomRegistry.layer))
}
