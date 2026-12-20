/** The session's exhibits in the order the gallery lists them, for the registry to spread in. */
import type { Exhibit } from "../core/exhibit.ts"
import { choiceAnswerExhibit, confidencePickerExhibit } from "./cont-session-answers.exhibit.ts"
import { keyHintsExhibit, sessionBarExhibit, steerMenuExhibit } from "./cont-session-controls.exhibit.ts"
import { leaseNoticeExhibit, replayBannerExhibit, tutorWaitingExhibit } from "./cont-session-notices.exhibit.ts"
import { finalCheckExhibit, levelChangeExhibit, sessionSummaryExhibit } from "./cont-session-outcomes.exhibit.ts"
import { artifactSceneExhibit, diagramSceneExhibit } from "./cont-session-pictures.exhibit.ts"
import { codeWalkSceneExhibit, timelineExhibit } from "./cont-session-scenes.exhibit.ts"
import { sessionShellExhibit } from "./cont-session-shell.exhibit.ts"
import { argumentMapExhibit, stageExhibit } from "./cont-session-stage.exhibit.ts"

export const contSessionExhibits: ReadonlyArray<Exhibit> = [
  sessionShellExhibit,
  stageExhibit,
  argumentMapExhibit,
  timelineExhibit,
  codeWalkSceneExhibit,
  diagramSceneExhibit,
  artifactSceneExhibit,
  choiceAnswerExhibit,
  confidencePickerExhibit,
  levelChangeExhibit,
  sessionBarExhibit,
  steerMenuExhibit,
  replayBannerExhibit,
  tutorWaitingExhibit,
  leaseNoticeExhibit,
  keyHintsExhibit,
  sessionSummaryExhibit,
  finalCheckExhibit
]
