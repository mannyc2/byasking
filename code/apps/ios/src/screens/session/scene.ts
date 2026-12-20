/** The thing on the stage, drawn by the native component for its kind. */
import type { Native } from "@effect/ui-native"
import { Stack, Text } from "@tutor/design-system/native"
import type { StageBeat, StageScene } from "@tutor/domain/beat"
import type { PassagePhrase } from "@tutor/ui/corpus/logic"
import { Passage } from "@tutor/ui/corpus/native"
import { StatedGuess } from "@tutor/ui/native"
import type { StageContext } from "@tutor/ui/session-stage/logic"
import { ArgumentMap, ArtifactScene, CodeWalk, DiagramScene, Timeline } from "@tutor/ui/session-stage/native"
import { Loading } from "../parts.ts"
import { Panel, SessionMessage as Message, type SessionModel } from "./model.ts"
import { type Showing, stageOf } from "./showing.ts"

type M = Message
type H = Native.H<M>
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

const passage = (h: H, model: SessionModel, { on, standing }: Showing, scene: PassageScene) => {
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

/**
 * The scene's own component. A diagram is drawn as its graph and outline:
 * the board engine is the web's, so the phone shows the parts to press.
 */
const drawn = (h: H, model: SessionModel, shown: Showing) => {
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
      return DiagramScene(h, {
        ...stage,
        label: scene.label,
        diagram: { _tag: "Ready", diagram: scene },
        outlineOpen: model.outline,
        onToggleOutline: (open) => Message.ToggledOutline({ open })
      })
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
      return source._tag === "Passage" ? passage(h, model, shown, source) : Text(h).children(scene.label)
  }
}

export const SceneView = (h: H, model: SessionModel, shown: Showing) => {
  const scene = drawn(h, model, shown)
  // An argument map has the place for it. Anywhere else it goes under the whole.
  const guess = shown.scene._tag === "ArgumentMap" ? undefined : guessOf(model, shown)
  return guess === undefined ? scene : Stack(h, { gap: 4 }).children(scene, StatedGuess(h, guess))
}
