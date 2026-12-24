/** The dashboard's components as native iOS views: the same names and options as the web's. */
import { onNative } from "./kit/kit.native.ts"
import * as views from "./views.ts"

export { AccountMenu } from "./account-menu/account-menu.native.ts"
export { AppShell } from "./app-shell/app-shell.native.ts"
export { LevelLadder } from "./level-ladder/level-ladder.native.ts"
export { Nav } from "./nav/nav.native.ts"
export { SkillStrip } from "./skill-strip/skill-strip.native.ts"
export { SkillMap } from "./skill-map/skill-map.native.ts"

export const CorrectGrade = onNative(views.CorrectGrade)
export const CourseHeader = onNative(views.CourseHeader)
export const EvidenceList = onNative(views.EvidenceList)
export const FilterBar = onNative(views.FilterBar)
export const HistoryList = onNative(views.HistoryList)
export const LiveStatus = onNative(views.LiveStatus)
export const Misconceptions = onNative(views.Misconceptions)
export const RaiseLevel = onNative(views.RaiseLevel)
export const RetentionCurve = onNative(views.RetentionCurve)
