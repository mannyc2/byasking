import { onNative } from "./kit/kit.native.ts"
import * as views from "./views.ts"

export { ArgumentMap } from "./argument-map/argument-map.native.ts"
export { ArtifactScene } from "./artifact-scene/artifact-scene.native.ts"
export { ChoiceAnswer } from "./choice-answer/choice-answer.native.ts"
export { ConfidencePicker } from "./confidence-picker/confidence-picker.native.ts"
export { KeyHints } from "./key-hints/key-hints.native.ts"
export { SessionBar } from "./session-bar/session-bar.native.ts"
export { SessionShell } from "./session-shell/session-shell.native.ts"
export { Stage } from "./stage/stage.native.ts"
export { Timeline } from "./timeline/timeline.native.ts"

export const CodeWalk = onNative(views.CodeWalk)
export const DiagramScene = onNative(views.DiagramScene)
export const FinalCheck = onNative(views.FinalCheck)
export const LeaseNotice = onNative(views.LeaseNotice)
export const LevelChange = onNative(views.LevelChange)
export const ReplayBanner = onNative(views.ReplayBanner)
export const SessionSummary = onNative(views.SessionSummary)
export const SteerMenu = onNative(views.SteerMenu)
export const TeacherMenu = onNative(views.TeacherMenu)
export const TutorWaiting = onNative(views.TutorWaiting)
