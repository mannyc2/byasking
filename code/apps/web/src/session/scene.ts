/** The thing on the stage, drawn by the component for its kind. */
import { AsyncResult } from "effect/reactivity"
import { Option } from "effect"
import { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { StageBeat, StageScene } from "@tutor/domain/beat"
import { Row, Stack, Text } from "@tutor/design-system/web"
import { Passage } from "@tutor/ui/corpus/web"
import type { PassagePhrase } from "@tutor/ui/corpus/logic"
import type { DiagramModel, StageContext } from "@tutor/ui/session-stage/logic"
import { ArgumentMap, ArtifactScene, CodeWalk, DiagramScene, Timeline } from "@tutor/ui/session-stage/web"
import { ItemMenu, StatedGuess } from "@tutor/ui/web"
import { Loading } from "../pages/parts.ts"
import type { Board } from "./Board.ts"
import { BoardView, type LiveOptions } from "./boardView.ts"
import { GUESS, Panel, SessionMessage as Message, type SessionModel } from "./definition.ts"
import { type Showing, stageOf } from "./showing.ts"

type M = Message
type H = Html.H<M>
type Content = View.Content<M, never>
type PassageScene = Extract<StageScene, { readonly _tag: "Passage" }>

const pressed = (part: string | null) => Message.PressedPart({ part })

const stageContext = (model: SessionModel, { on, standing }: Showing): StageContext<M> => {
  const { panel } = model
  // Where the question has choices, they are the answer, so a part of the stage isn't.
  const takesParts = standing === "AwaitingAnswer" && on.beat.ask?._tag !== "Choice"
  return {
    state: stageOf(standing),
    ...(takesParts ? { onPress: pressed } : {}),
    ...(standing === "Replaying" || model.draft.picked === null ? {} : { selectedId: model.draft.picked }),
    menu: {
      open: panel?._tag === "Menu" ? panel.part : null,
      onToggle: (part, open) => Message.Toggled({ panel: Panel.Menu({ part }), open }),
      onPick: (part, action) => Message.PickedAction({ part, action })
    }
  }
}

/** The tutor's marks on a whole unit come after the phrases the scene was shown with. */
const phrasesIn = ({ marks }: StageBeat, { phrases = [], units }: PassageScene): ReadonlyArray<PassagePhrase> => [
  ...phrases,
  ...marks.flatMap(({ part, signal }) => {
    const unit = units.find(({ ref }) => ref === part)
    return unit === undefined || signal === null ? [] : [{ ref: unit.ref, words: unit.text, signal }]
  })
]

const passage = (
  h: H,
  model: SessionModel,
  { on, standing }: Showing,
  beat: StageBeat,
  scene: PassageScene
): Content => {
  const { span } = model.draft
  const picking = standing === "AwaitingAnswer"
  return Passage(h, {
    key: on.beat.id,
    source: scene.source,
    units: scene.units,
    phrases: phrasesIn(beat, scene),
    ...(picking ? { onPress: (ref: string) => Message.PressedUnit({ ref }) } : {}),
    state: !picking ? { _tag: "Reading" } : span === null ? { _tag: "Selecting" } : { _tag: "Selected", ...span }
  })
}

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
    label: scene.label,
    diagram: waiting ? { _tag: "Loading" } : { _tag: "Ready", diagram: scene },
    outlineOpen: model.outline,
    onToggleOutline: (open) => Message.ToggledOutline({ open }),
    renderBoard: Option.isNone(board)
      ? undefined
      : (shown) => BoardView(h, { ...stage, board: board.value, diagram: shown, live })
  })
}

/** The tutor's reading of what the learner said, under the part it's about or under the scene. */
const guessOf = (model: SessionModel, { on, standing }: Showing) => {
  const guess = on.source?.guess
  if (guess === undefined || standing === "Replaying") return undefined
  const { lead, readings, under, value } = guess
  return {
    key: `${on.beat.id}:guess`,
    under,
    lead,
    readings,
    value: model.reading ?? value,
    onChange: (next: string) => Message.ChangedReading({ value: next })
  }
}

/** The guess with its own menu, so the learner can ask why the tutor read it that way, or take it back (decision 13). */
const guessMenu = (
  h: H,
  { panel }: SessionModel,
  { key, lead, readings, value }: NonNullable<ReturnType<typeof guessOf>>,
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
  const { live, on, scene, standing } = shown
  const stage = { key: on.beat.id, ...stageContext(model, shown) }
  const { source } = on
  switch (scene._tag) {
    case "ArgumentMap":
      return ArgumentMap(h, { ...stage, scene, guess: guessOf(model, shown) })
    case "Timeline":
      return model.now === null
        ? Loading(h, `Loading ${scene.label}`)
        : Timeline(h, { ...stage, scene, now: model.now })
    case "CodeWalk":
      return CodeWalk(h, { ...stage, scene, mode: "read" })
    case "Diagram":
      return diagram(h, model, scene, stage, liveOptions(model, shown), board)
    case "ArtifactBlocks": {
      const { pendingAnswer } = live.stage
      const sent = standing === "AwaitingTutor" && source !== undefined ? pendingAnswer : null
      const [block, value] =
        sent === null ? [model.draft.picked, model.draft.choice] : [sent.pickedNodeId, sent.pickedChoice]
      return ArtifactScene(h, {
        ...stage,
        label: scene.label,
        size: "full",
        artifact: { _tag: sent === null ? "Ready" : "Answered", artifact: scene },
        answers: typeof block === "string" && typeof value === "string" ? { [block]: value } : {},
        onAnswer: (into, picked) => Message.PickedChoice({ block: into, value: picked })
      })
    }
    case "Passage":
      return source?.scene._tag === "Passage" ? passage(h, model, shown, source, source.scene) : View.text("")
  }
}

export const SceneView = (
  h: H,
  model: SessionModel,
  shown: Showing,
  board: AsyncResult.AsyncResult<Board, unknown>
): Content => {
  const scene = drawn(h, model, shown, board)
  const guess = guessOf(model, shown)
  if (guess === undefined) return scene
  // An argument map has the place for it. Anywhere else it goes under the whole.
  const inPlace = shown.scene._tag === "ArgumentMap"
  const words = inPlace
    ? Text(h, { role: "small", tone: "quiet" }).children("What the tutor made of your words")
    : StatedGuess(h, guess)
  return Stack(h, { gap: 4 }).children(scene, Row(h).children(guessMenu(h, model, guess, words)))
}
