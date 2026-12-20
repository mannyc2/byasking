/** The thing on the stage, drawn by the component for its kind. */
import { AsyncResult } from "effect/reactivity"
import { Option } from "effect"
import { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { StageBeat, StageScene } from "@tutor/domain/beat"
import { Stack } from "@tutor/design-system/web"
import { Passage } from "@tutor/ui/corpus/web"
import type { PassagePhrase } from "@tutor/ui/corpus/logic"
import type { DiagramModel, StageContext } from "@tutor/ui/session-stage/logic"
import { ArgumentMap, ArtifactScene, CodeWalk, DiagramScene, Timeline } from "@tutor/ui/session-stage/web"
import { StatedGuess } from "@tutor/ui/web"
import { Loading } from "../pages/parts.ts"
import { type Board, BoardView } from "./Board.ts"
import { Panel, SessionMessage as Message, type SessionModel } from "./definition.ts"
import { type Showing, stageOf } from "./showing.ts"

type M = Message
type H = Html.H<M>
type Content = View.Content<M, never>
type PassageScene = Extract<StageScene, { readonly _tag: "Passage" }>

const pressed = (part: string | null) => Message.PressedPart({ part })

const stageContext = (model: SessionModel, { on, standing }: Showing): StageContext<M> => {
  const { panel } = model
  // Where the question has choices, they are the answer, so a part of the stage isn't.
  const takesParts = standing === "AwaitingAnswer" && on.source.ask?._tag !== "Choice"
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

const passage = (h: H, model: SessionModel, { on, standing }: Showing, scene: PassageScene): Content => {
  const { span } = model.draft
  const picking = standing === "AwaitingAnswer"
  return Passage(h, {
    key: on.beat.id,
    source: scene.source,
    units: scene.units,
    phrases: phrasesIn(on.source, scene),
    ...(picking ? { onPress: (ref: string) => Message.PressedUnit({ ref }) } : {}),
    state: !picking ? { _tag: "Reading" } : span === null ? { _tag: "Selecting" } : { _tag: "Selected", ...span }
  })
}

const diagram = (
  h: H,
  model: SessionModel,
  scene: DiagramModel,
  stage: StageContext<M> & { readonly key: string },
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
      : (shown) => BoardView(h, { ...stage, board: board.value, diagram: shown })
  })
}

/** The tutor's reading of what the learner said, under the part it's about or under the scene. */
const guessOf = (model: SessionModel, { on, standing }: Showing) => {
  const { guess } = on.source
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

const drawn = (h: H, model: SessionModel, shown: Showing, board: AsyncResult.AsyncResult<Board, unknown>): Content => {
  const { live, on, scene, standing } = shown
  const stage = { key: on.beat.id, ...stageContext(model, shown) }
  const { scene: source } = on.source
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
      return diagram(h, model, scene, stage, board)
    case "ArtifactBlocks": {
      const { pendingAnswer } = live.stage
      const sent = standing === "AwaitingTutor" ? pendingAnswer : null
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
      return source._tag === "Passage" ? passage(h, model, shown, source) : View.text("")
  }
}

export const SceneView = (
  h: H,
  model: SessionModel,
  shown: Showing,
  board: AsyncResult.AsyncResult<Board, unknown>
): Content => {
  const scene = drawn(h, model, shown, board)
  // An argument map has the place for it. Anywhere else it goes under the whole.
  const guess = shown.scene._tag === "ArgumentMap" ? undefined : guessOf(model, shown)
  return guess === undefined ? scene : Stack(h, { gap: 4 }).children(scene, StatedGuess(h, guess))
}
