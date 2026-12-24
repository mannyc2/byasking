/** The thing on the stage, drawn by the component for its kind. */
import type { OpenTui } from "@effect/ui-opentui"
import type { Shown } from "@tutor/client/sessionStage"
import { artifactProps, diagramProps, guessProps, passageProps, stageProps } from "@tutor/client/sessionView"
import { Panel } from "@tutor/client/sessionModel"
import { Stack } from "@tutor/design-system/tui"
import { Passage } from "@tutor/ui/corpus/tui"
import { ArgumentMap, ArtifactScene, CodeWalk, DiagramScene, Timeline } from "@tutor/ui/session-stage/tui"
import { StatedGuess } from "@tutor/ui/tui"
import type { DateTime } from "effect"
import { SessionMessage as Message, type SessionModel } from "./definition.ts"

type H = OpenTui.H<Message>

/** The guess, with a way to ask for its reason, which only the terminal has beside it. */
const guessOf = (model: SessionModel, shown: Shown) => {
  const guess = guessProps(model, shown)
  return guess && { ...guess, onWhy: Message.Toggled({ panel: Panel.Why({ part: guess.under }), open: true }) }
}

const drawn = (h: H, model: SessionModel, shown: Shown, now: DateTime.Zoned) => {
  const { scene } = shown
  const stage = stageProps(model, shown)
  switch (scene._tag) {
    case "ArgumentMap":
      return ArgumentMap(h, { ...stage, scene, guess: guessOf(model, shown) })
    case "Timeline":
      return Timeline(h, { ...stage, scene, now })
    case "CodeWalk":
      return CodeWalk(h, { ...stage, scene, mode: "read" })
    case "Diagram":
      return DiagramScene(h, { ...stage, ...diagramProps(model, scene), diagram: { _tag: "Ready", diagram: scene } })
    case "ArtifactBlocks":
      return ArtifactScene(h, { ...stage, ...artifactProps(model, shown, scene) })
    case "Passage": {
      const passage = passageProps(model, shown)
      return Stack(h).children(passage !== undefined && Passage(h, passage))
    }
  }
}

export const SceneView = (h: H, model: SessionModel, shown: Shown, now: DateTime.Zoned) => {
  // An argument map has the place for it. Anywhere else it goes under the whole.
  const guess = shown.scene._tag === "ArgumentMap" ? undefined : guessOf(model, shown)
  return Stack(h, { gap: 4 }).children(drawn(h, model, shown, now), guess !== undefined && StatedGuess(h, guess))
}
