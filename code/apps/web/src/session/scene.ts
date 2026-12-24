/** The thing on the stage, drawn by the component for its kind. */
import { AsyncResult } from "effect/reactivity"
import { Option } from "effect"
import { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Panel } from "@tutor/client/sessionModel"
import { artifactProps, diagramProps, guessProps, passageProps, stageProps } from "@tutor/client/sessionView"
import { Row, Stack, Text } from "@tutor/design-system/web"
import { Passage } from "@tutor/ui/corpus/web"
import type { DiagramModel, StageContext } from "@tutor/ui/session-stage/logic"
import { ArgumentMap, ArtifactScene, CodeWalk, DiagramScene, Timeline } from "@tutor/ui/session-stage/web"
import { ItemMenu, StatedGuess } from "@tutor/ui/web"
import { Loading } from "../pages/parts.ts"
import type { Board } from "./Board.ts"
import { BoardView, type LiveOptions } from "./boardView.ts"
import { GUESS, SessionMessage as Message, type SessionModel } from "./definition.ts"
import { type Showing } from "./showing.ts"

type M = Message
type H = Html.H<M>
type Content = View.Content<M, never>

/** The diagram can be zoomed and moved while nobody is talking over it. Our own tutor hears what was moved. */
const liveOptions = (model: SessionModel, { standing }: Showing): LiveOptions<M> | undefined =>
  standing !== "AwaitingAnswer"
    ? undefined
    : {
        open: model.exploring,
        onToggle: (open) => Message.ToggledBoard({ open }),
        ...(model.teacher === "here" ? { onMove: (words: string) => Message.MovedPart({ words }) } : {})
      }

const diagram = (
  h: H,
  model: SessionModel,
  scene: DiagramModel,
  stage: StageContext<M> & { readonly key: string },
  live: LiveOptions<M> | undefined,
  drawn: AsyncResult.AsyncResult<Board, unknown>
): Content => {
  const { key } = stage
  const board = Option.filter(AsyncResult.value(drawn), ({ beat }) => beat === key)
  // The drawing takes a moment. If it can't be made at all, the scene's own graph stands in for it.
  const waiting = Option.isNone(board) && !AsyncResult.isFailure(drawn)
  return DiagramScene(h, {
    ...stage,
    ...diagramProps(model, scene),
    diagram: waiting ? { _tag: "Loading" } : { _tag: "Ready", diagram: scene },
    renderBoard: Option.isNone(board)
      ? undefined
      : (shown) => BoardView(h, { ...stage, board: board.value, diagram: shown, live })
  })
}

/** The guess with its own menu, so the learner can ask why the tutor read it that way, or take it back (decision 13). */
const guessMenu = (
  h: H,
  { panel }: SessionModel,
  { key, lead, readings, value }: NonNullable<ReturnType<typeof guessProps>>,
  content: Content
): Content =>
  ItemMenu(
    h,
    {
      key: `${key}:menu`,
      name: `${lead} ${readings.find((reading) => reading.value === value)?.words ?? value}`,
      made: "tutor",
      open: panel?._tag === "Menu" && panel.part === GUESS,
      onToggle: (open) => Message.Toggled({ panel: Panel.Menu({ part: GUESS }), open }),
      onPick: (action) => Message.PickedAction({ part: GUESS, action })
    },
    content
  )

const drawn = (h: H, model: SessionModel, shown: Showing, board: AsyncResult.AsyncResult<Board, unknown>): Content => {
  const { scene } = shown
  const stage = stageProps(model, shown)
  switch (scene._tag) {
    case "ArgumentMap":
      return ArgumentMap(h, { ...stage, scene, guess: guessProps(model, shown) })
    case "Timeline":
      return model.now === null
        ? Loading(h, `Loading ${scene.label}`)
        : Timeline(h, { ...stage, scene, now: model.now })
    case "CodeWalk":
      return CodeWalk(h, { ...stage, scene, mode: "read" })
    case "Diagram":
      return diagram(h, model, scene, stage, liveOptions(model, shown), board)
    case "ArtifactBlocks":
      return ArtifactScene(h, { ...stage, ...artifactProps(model, shown, scene) })
    case "Passage": {
      const passage = passageProps(model, shown)
      return passage === undefined ? View.text("") : Passage(h, passage)
    }
  }
}

export const SceneView = (
  h: H,
  model: SessionModel,
  shown: Showing,
  board: AsyncResult.AsyncResult<Board, unknown>
): Content => {
  const scene = drawn(h, model, shown, board)
  const guess = guessProps(model, shown)
  if (guess === undefined) return scene
  // An argument map has the place for it. Anywhere else it goes under the whole.
  const inPlace = shown.scene._tag === "ArgumentMap"
  const words = inPlace
    ? Text(h, { role: "small", tone: "quiet" }).children("What the tutor made of your words")
    : StatedGuess(h, guess)
  return Stack(h, { gap: 4 }).children(scene, Row(h).children(guessMenu(h, model, guess, words)))
}
