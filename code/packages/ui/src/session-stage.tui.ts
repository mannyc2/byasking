/** The session's components as terminal views: the same names and options as the web's. */
import { onTui } from "./kit/kit.tui.ts"
import * as views from "./views.ts"

export { ArgumentMap } from "./argument-map/argument-map.tui.ts"
export { CHOICE_KEYS, ChoiceAnswer } from "./choice-answer/choice-answer.tui.ts"
export { ConfidencePicker } from "./confidence-picker/confidence-picker.tui.ts"
export { KeyHints } from "./key-hints/key-hints.tui.ts"
export { LeaseNotice } from "./lease-notice/lease-notice.tui.ts"
export { LevelChange } from "./level-change/level-change.tui.ts"
export { SessionBar } from "./session-bar/session-bar.tui.ts"
export { SessionShell } from "./session-shell/session-shell.tui.ts"
export { SessionSummary } from "./session-summary/session-summary.tui.ts"
export { Stage, type TerminalStageOptions } from "./stage/stage.tui.ts"
export { steerKeys, SteerMenu } from "./steer-menu/steer-menu.tui.ts"
export { Timeline } from "./timeline/timeline.tui.ts"

export const ArtifactScene = onTui(views.ArtifactScene)
export const CodeWalk = onTui(views.CodeWalk)
export const DiagramScene = onTui(views.DiagramScene)
export const FinalCheck = onTui(views.FinalCheck)
export const ReplayBanner = onTui(views.ReplayBanner)
export const TutorWaiting = onTui(views.TutorWaiting)
