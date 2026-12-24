/** The dashboard's components as terminal views: the same names and options as the web's. */
import { onTui } from "./kit/kit.tui.ts"
import * as views from "./views.ts"

export { AccountMenu } from "./account-menu/account-menu.tui.ts"
export {
  AppShell,
  PAGE_COLUMNS,
  PageScroll,
  type TerminalShellOptions,
  type TerminalShellSlots
} from "./app-shell/app-shell.tui.ts"
export { LevelLadder } from "./level-ladder/level-ladder.tui.ts"
export { Nav } from "./nav/nav.tui.ts"
export { RAISE_KEY, RaiseLevel } from "./raise-level/raise-level.tui.ts"
export { RetentionCurve } from "./retention-curve/retention-curve.tui.ts"
export { SkillMap } from "./skill-map/skill-map.tui.ts"

export const CorrectGrade = onTui(views.CorrectGrade)
export const CourseHeader = onTui(views.CourseHeader)
export const EvidenceList = onTui(views.EvidenceList)
export const FilterBar = onTui(views.FilterBar)
export const HistoryList = onTui(views.HistoryList)
export const LiveStatus = onTui(views.LiveStatus)
export const Misconceptions = onTui(views.Misconceptions)
