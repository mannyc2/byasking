/** The shared components as terminal views: the same names and options as the web's and the phone's. */
import { onTui } from "./kit/kit.tui.ts"
import * as views from "./views.ts"

export { AgentActivity } from "./agent-activity/agent-activity.tui.ts"
export { AnswerBar } from "./answer-bar/answer-bar.tui.ts"
export { Caption } from "./caption/caption.tui.ts"
export { DataList } from "./data-list/data-list.tui.ts"
export { ItemMenu } from "./item-menu/item-menu.tui.ts"
export { LevelMeter, MissingEvidence } from "./level/level.tui.ts"
export { EmptyState, ErrorState, Page, PageHeader, Section } from "./page/page.tui.ts"
export {
  GUESS_KEYS,
  StatedGuess,
  StatedGuessComponent,
  type TerminalStatedGuessOptions
} from "./stated-guess/stated-guess.tui.ts"
export { STEP_KEYS, StepDots } from "./step-dots/step-dots.tui.ts"
export { TodayScreen } from "./today/today.tui.ts"

export const Citation = onTui(views.Citation)
export const ConfirmDialog = onTui(views.ConfirmDialog)
export const ConnectAgent = onTui(views.ConnectAgent)
export const Due = onTui(views.Due)
export const Provenance = onTui(views.Provenance)
export const WhyPanel = onTui(views.WhyPanel)
