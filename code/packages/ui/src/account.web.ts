/** Signing in, connecting agents, the settings tabs and the mails, as HTML views. Names match the other surface's. */
import { onWeb } from "./kit/kit.web.ts"
import * as views from "./views.ts"

export { AgeGate } from "./age-gate/age-gate.web.ts"
export { AuthCard } from "./auth-card/auth-card.web.ts"
export { Nudges } from "./nudges/nudges.web.ts"
export { type SignInSlot, Tokens } from "./tokens/tokens.web.ts"
export { TutorKey } from "./tutor-key/tutor-key.web.ts"

export const Appearance = onWeb(views.Appearance)
export const CheckEmail = onWeb(views.CheckEmail)
export const ConnectedAgents = onWeb(views.ConnectedAgents)
export const ConsentScreen = onWeb(views.ConsentScreen)
export const DataExport = onWeb(views.DataExport)
export const DeleteAccount = onWeb(views.DeleteAccount)
export const DeviceCode = onWeb(views.DeviceCode)
export const MagicLinkEmail = onWeb(views.MagicLinkEmail)
export const MagicLinkLanding = onWeb(views.MagicLinkLanding)
export const NudgeEmail = onWeb(views.NudgeEmail)
export const Profile = onWeb(views.Profile)
export const SignInForm = onWeb(views.SignInForm)
export const StepUpPrompt = onWeb(views.StepUpPrompt)
