/** The stage's diagram on a live board, to zoom, drag and walk by the keys. The board lives as long as it's shown. */
import * as Layers from "@effect-diagram/board/Layers"
import { Skeleton, Text } from "@tutor/design-system/web"
import { Signal } from "@tutor/design-system/options"
import { boardActionStream, makeTutorBoard, type TutorBoard } from "@tutor/diagram/board"
import { signalRules, tutorLook } from "@tutor/diagram/look"
import { DiagramTypeName, TutorBoardAction } from "@tutor/diagram/types"
import { TutorBoardView } from "@tutor/diagram/web"
import * as Look from "@effect-diagram/scene/Look"
import { Effect, Predicate, Schema, Stream } from "effect"
import { AtomRegistry } from "effect/reactivity"
import { Component, Subscription, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"

const isBoard = (u: unknown): u is TutorBoard => Predicate.hasProperty(u, "diagramType") && "actions" in u

const Props = Schema.Struct({
  type: DiagramTypeName,
  model: Schema.Unknown,
  signals: Schema.Record(Schema.String, Signal),
  label: Schema.String
})

const Message = UiSchema.TaggedEnum({
  Opened: { board: Schema.declare(isBoard) },
  Failed: {},
  Did: { action: TutorBoardAction }
})

const Events = UiSchema.TaggedEnum({
  /** The one part picked, by its key. `null` once none is. */
  Picked: { part: Schema.NullOr(Schema.String) },
  Moved: { words: Schema.String }
})

/** A board, then everything the learner does on it. The page's own text measure and animation frames drive it. */
const opened = ({ model, signals, type }: typeof Props.Type) =>
  makeTutorBoard(type, model, { look: Look.merge(tutorLook, { rules: signalRules(signals) }) }).pipe(
    Effect.map((board) =>
      Stream.concat(
        Stream.succeed(Message.Opened({ board })),
        Stream.map(boardActionStream(board), (action) => Message.Did({ action }))
      )
    ),
    Stream.unwrap,
    Stream.catch(() => Stream.succeed(Message.Failed())),
    Stream.scoped,
    Stream.provide(typeof document === "undefined" ? Layers.headless : Layers.browser)
  )

/** The engine's zoom buttons come bare, so they take the look of the page's own small ones. */
const ZOOM =
  ".ed-zoom-hud{display:flex;align-items:center;justify-content:center;gap:var(--sp-2);margin-top:var(--sp-3);font:var(--t-small);color:var(--n-text-quiet)}" +
  ".ed-zoom-hud output{min-width:5ch;text-align:center}" +
  ".ed-zoom-hud button{min-width:36px;min-height:36px;padding:0 var(--sp-3);font:var(--t-label);color:var(--n-text);background:var(--n-surface);border:1px solid var(--n-line-strong);border-radius:var(--r-2);cursor:pointer}"

export const LiveBoard = Html.component({
  name: "LiveBoard",
  props: Props,
  model: Schema.Struct({ board: Schema.NullOr(Schema.declare(isBoard)), failed: Schema.Boolean }),
  message: Message,
  events: Events,
  // A board can't be written down. Coming back opens it again.
  restore: false
})
  .make({
    init: () => ({ board: null, failed: false }),
    update: {
      Opened: ($, { board }) => $.evolve({ board }),
      Failed: ($) => $.evolve({ failed: true }),
      Did: ($, { action }) => {
        switch (action.kind) {
          case "press":
          case "select":
            return $.emit(Events.Picked({ part: action.picked.length === 1 ? action.part : null }))
          default:
            return action.label === undefined ? $.model : $.emit(Events.Moved({ words: action.label }))
        }
      }
    },
    subscriptions: ({ props }) => [Subscription.make("board", opened(props))],
    view: (h, { board, failed }) =>
      failed
        ? Text(h, { tone: "quiet" })
            .attr("role", "status")
            .children("The live board couldn't open. The picture still works.")
        : board === null
          ? Skeleton(h, { height: 240 })
          : // It's as big as its drawing, and zooms and moves inside that.
            h.div.children(
              h.el("style").children(ZOOM),
              TutorBoardView(h, { board, key: "board", label: h.props.label, zoomHud: true })
            )
  })
  // The board's view has a registry of its own, but while that one is being built it reads the one above.
  .pipe(Component.provide(AtomRegistry.layer))
