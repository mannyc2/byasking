import { onWeb } from "./kit/kit.web.ts"
import * as views from "./views.ts"

export { ArgumentMap } from "./argument-map/argument-map.web.ts"
export { ChoiceAnswer } from "./choice-answer/choice-answer.web.ts"
export { ConfidencePicker } from "./confidence-picker/confidence-picker.web.ts"
export { DiagramScene, type DiagramSceneWebOptions } from "./diagram-scene/diagram-scene.web.ts"
export { KeyHints } from "./key-hints/key-hints.web.ts"
export { SessionBar } from "./session-bar/session-bar.web.ts"
export { SessionShell } from "./session-shell/session-shell.web.ts"
export { Stage } from "./stage/stage.web.ts"
export { Timeline } from "./timeline/timeline.web.ts"

export const ArtifactScene = onWeb(views.ArtifactScene)
export const CodeWalk = onWeb(views.CodeWalk)
export const FinalCheck = onWeb(views.FinalCheck)
export const LeaseNotice = onWeb(views.LeaseNotice)
export const LevelChange = onWeb(views.LevelChange)
export const ReplayBanner = onWeb(views.ReplayBanner)
export const SessionSummary = onWeb(views.SessionSummary)
export const SteerMenu = onWeb(views.SteerMenu)
export const TeacherMenu = onWeb(views.TeacherMenu)
export const TutorWaiting = onWeb(views.TutorWaiting)
