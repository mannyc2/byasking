import { onWeb } from "./kit/kit.web.ts"
import * as views from "./views.ts"

export { AnswerBar } from "./answer-bar/answer-bar.web.ts"
export { Avatar } from "./avatar/avatar.web.ts"
export { Badge } from "./badge/badge.web.ts"
export { BrandMark } from "./brand-mark/brand-mark.web.ts"
export { Caption } from "./caption/caption.web.ts"
export { CheckList } from "./check-list/check-list.web.ts"
export { ConnectAgent } from "./connect-agent/connect-agent.web.ts"
export { CourseRoster } from "./course-roster/course-roster.web.ts"
export { DataList } from "./data-list/data-list.web.ts"
export { Emblem } from "./emblem/emblem.web.ts"
export { ItemMenu } from "./item-menu/item-menu.web.ts"
export { LevelRing } from "./level-ring/level-ring.web.ts"
export { LevelMeter, MissingEvidence } from "./level/level.web.ts"
export { EmptyState, ErrorState, PageHeader, Section } from "./page/page.web.ts"
export { Meta } from "./meta/meta.web.ts"
export { Panel } from "./panel/panel.web.ts"
export { StatedGuess, StatedGuessComponent } from "./stated-guess/stated-guess.web.ts"
export { Stats } from "./stat/stat.web.ts"
export { StepDots } from "./step-dots/step-dots.web.ts"
export { StatusLine } from "./status-line/status-line.web.ts"
export { Tile } from "./tile/tile.web.ts"

export const AgentActivity = onWeb(views.AgentActivity)
export const Citation = onWeb(views.Citation)
export const ConfirmDialog = onWeb(views.ConfirmDialog)
export const Due = onWeb(views.Due)
export const Provenance = onWeb(views.Provenance)
export const TodayScreen = onWeb(views.TodayScreen)
export const WhyPanel = onWeb(views.WhyPanel)
