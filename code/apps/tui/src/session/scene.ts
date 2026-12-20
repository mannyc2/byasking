/** The thing on the stage, drawn by the component for its kind. */
import type { OpenTui } from "@effect/ui-opentui"
import { Stack } from "@tutor/design-system/tui"
import { Passage } from "@tutor/ui/corpus/tui"
import type { StageContext } from "@tutor/ui/session-stage/logic"
import { ArgumentMap, ArtifactScene, CodeWalk, DiagramScene, Timeline } from "@tutor/ui/session-stage/tui"
import { StatedGuess } from "@tutor/ui/tui"
import type { DateTime } from "effect"
import { Panel, SessionMessage as Message, type SessionModel } from "./definition.ts"
import { type Showing, stageOf } from "./showing.ts"

type M = Message
type H = OpenTui.H<M>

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

const passage = (h: H, model: SessionModel, { on, standing }: Showing) => {
  const { span } = model.draft
  const picking = standing === "AwaitingAnswer"
  return (
    on.passage !== undefined &&
    Passage(h, {
      key: on.beat.id,
      source: on.passage.source,
      units: on.passage.units,
      phrases: on.passage.phrases,
      ...(picking ? { onPress: (ref: string) => Message.PressedUnit({ ref }) } : {}),
      state: !picking ? { _tag: "Reading" } : span === null ? { _tag: "Selecting" } : { _tag: "Selected", ...span }
    })
  )
}

/** The tutor's reading of what the learner said, under the part it's about or under the scene. */
const guessOf = (model: SessionModel, { on, standing }: Showing) => {
  const { guess } = on
  if (guess === undefined || standing === "Replaying") return undefined
  const { lead, readings, under, value } = guess
  return {
    key: `${on.beat.id}:guess`,
    under,
    lead,
    readings,
    value: model.reading ?? value,
    onChange: (next: string) => Message.ChangedReading({ value: next }),
    onWhy: Message.Toggled({ panel: Panel.Why({ part: under }), open: true })
  }
}

const drawn = (h: H, model: SessionModel, shown: Showing, now: DateTime.Zoned) => {
  const { live, on, scene, standing } = shown
  const stage = { key: on.beat.id, ...stageContext(model, shown) }
  switch (scene._tag) {
    case "ArgumentMap":
      return ArgumentMap(h, { ...stage, scene, guess: guessOf(model, shown) })
    case "Timeline":
      return Timeline(h, { ...stage, scene, now })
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
      return Stack(h).children(passage(h, model, shown))
  }
}

export const SceneView = (h: H, model: SessionModel, shown: Showing, now: DateTime.Zoned) => {
  // An argument map has the place for it. Anywhere else it goes under the whole.
  const guess = shown.scene._tag === "ArgumentMap" ? undefined : guessOf(model, shown)
  return Stack(h, { gap: 4 }).children(drawn(h, model, shown, now), guess !== undefined && StatedGuess(h, guess))
}
