/** The dashboard's components as HTML. `dashboard.native.ts` has each under the same name. */
import { onWeb } from "./kit/kit.web.ts"
import * as views from "./views.ts"

export { AccountMenu } from "./account-menu/account-menu.web.ts"
export { AppShell } from "./app-shell/app-shell.web.ts"
export { FilterBar } from "./filter-bar/filter-bar.web.ts"
export { HistoryList } from "./history-list/history-list.web.ts"
export { LevelLadder } from "./level-ladder/level-ladder.web.ts"
export { Nav } from "./nav/nav.web.ts"
export { SkillStrip } from "./skill-strip/skill-strip.web.ts"
export { SkillMap } from "./skill-map/skill-map.web.ts"

export const CorrectGrade = onWeb(views.CorrectGrade)
export const CourseHeader = onWeb(views.CourseHeader)
export const EvidenceList = onWeb(views.EvidenceList)
export const LiveStatus = onWeb(views.LiveStatus)
export const Misconceptions = onWeb(views.Misconceptions)
export const RaiseLevel = onWeb(views.RaiseLevel)
export const RetentionCurve = onWeb(views.RetentionCurve)
