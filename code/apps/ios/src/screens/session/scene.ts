/** The thing on the stage, drawn by the native component for its kind. */
import type { Native } from "@effect/ui-native"
import type { Shown } from "@tutor/client/sessionStage"
import { artifactProps, diagramProps, guessProps, passageProps, stageProps } from "@tutor/client/sessionView"
import { Stack, Text } from "@tutor/design-system/native"
import { Passage } from "@tutor/ui/corpus/native"
import { StatedGuess } from "@tutor/ui/native"
import { ArgumentMap, ArtifactScene, CodeWalk, DiagramScene, Timeline } from "@tutor/ui/session-stage/native"
import { Loading } from "../parts.ts"
import type { SessionMessage, SessionModel } from "./model.ts"

type H = Native.H<SessionMessage>

/**
 * The scene's own component. A diagram is drawn as its graph and outline:
 * the board engine is the web's, so the phone shows the parts to press.
 */
const drawn = (h: H, model: SessionModel, shown: Shown) => {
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
      return DiagramScene(h, { ...stage, ...diagramProps(model, scene), diagram: { _tag: "Ready", diagram: scene } })
    case "ArtifactBlocks":
      return ArtifactScene(h, { ...stage, ...artifactProps(model, shown, scene) })
    case "Passage": {
      const passage = passageProps(model, shown)
      return passage === undefined ? Text(h).children(scene.label) : Passage(h, passage)
    }
  }
}

export const SceneView = (h: H, model: SessionModel, shown: Shown) => {
  const scene = drawn(h, model, shown)
  // An argument map has the place for it. Anywhere else it goes under the whole.
  const guess = shown.scene._tag === "ArgumentMap" ? undefined : guessProps(model, shown)
  return guess === undefined ? scene : Stack(h, { gap: 4 }).children(scene, StatedGuess(h, guess))
}
