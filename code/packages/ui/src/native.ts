import { onNative } from "./kit/kit.native.ts"
import * as views from "./views.ts"

export { AnswerBar } from "./answer-bar/answer-bar.native.ts"
export { Avatar } from "./avatar/avatar.native.ts"
export { Badge } from "./badge/badge.native.ts"
export { BrandMark } from "./brand-mark/brand-mark.native.ts"
export { Caption } from "./caption/caption.native.ts"
export { CheckList } from "./check-list/check-list.native.ts"
export { CourseRoster } from "./course-roster/course-roster.native.ts"
export { DataList } from "./data-list/data-list.native.ts"
export { Emblem } from "./emblem/emblem.native.ts"
export { ItemMenu } from "./item-menu/item-menu.native.ts"
export { LevelMeter, MissingEvidence } from "./level/level.native.ts"
export { LevelRing } from "./level-ring/level-ring.native.ts"
export { Meta } from "./meta/meta.native.ts"
export { EmptyState, ErrorState, PageHeader, Section } from "./page/page.native.ts"
export { Panel } from "./panel/panel.native.ts"
export { StatedGuess, StatedGuessComponent } from "./stated-guess/stated-guess.native.ts"
export { Stats } from "./stat/stat.native.ts"
export { StepDots } from "./step-dots/step-dots.native.ts"
export { StatusLine } from "./status-line/status-line.native.ts"
export { Tile } from "./tile/tile.native.ts"

export const AgentActivity = onNative(views.AgentActivity)
export const Citation = onNative(views.Citation)
export const ConfirmDialog = onNative(views.ConfirmDialog)
export const ConnectAgent = onNative(views.ConnectAgent)
export const Due = onNative(views.Due)
export const Provenance = onNative(views.Provenance)
export const TodayScreen = onNative(views.TodayScreen)
export const WhyPanel = onNative(views.WhyPanel)
