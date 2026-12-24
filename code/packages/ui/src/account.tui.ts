/** Signing in with a code, connecting agents and the settings, as terminal views. Names match the other surfaces'. */
import { onTui } from "./kit/kit.tui.ts"
import * as views from "./views.ts"

export { ConnectedAgents } from "./connected-agents/connected-agents.tui.ts"
export { DataExport } from "./data-export/data-export.tui.ts"
export { DeleteAccount } from "./delete-account/delete-account.tui.ts"
export { Tokens } from "./tokens/tokens.tui.ts"
export { TutorKey } from "./tutor-key/tutor-key.tui.ts"

export const Appearance = onTui(views.Appearance)
export const DeviceCode = onTui(views.DeviceCode)
export const Nudges = onTui(views.Nudges)
export const Profile = onTui(views.Profile)
export const StepUpPrompt = onTui(views.StepUpPrompt)
