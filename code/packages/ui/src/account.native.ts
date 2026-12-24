/** Signing in, connecting agents, the settings tabs and the mails, as native iOS views. Names match the other surface's. */
import { onNative } from "./kit/kit.native.ts"
import * as views from "./views.ts"

export { AuthCard } from "./auth-card/auth-card.native.ts"
export { Tokens } from "./tokens/tokens.native.ts"
export { TutorKey } from "./tutor-key/tutor-key.native.ts"

export const AgeGate = onNative(views.AgeGate)
export const Appearance = onNative(views.Appearance)
export const CheckEmail = onNative(views.CheckEmail)
export const ConnectedAgents = onNative(views.ConnectedAgents)
export const ConsentScreen = onNative(views.ConsentScreen)
export const DataExport = onNative(views.DataExport)
export const DeleteAccount = onNative(views.DeleteAccount)
export const DeviceCode = onNative(views.DeviceCode)
export const MagicLinkEmail = onNative(views.MagicLinkEmail)
export const MagicLinkLanding = onNative(views.MagicLinkLanding)
export const NudgeEmail = onNative(views.NudgeEmail)
export const Nudges = onNative(views.Nudges)
export const Profile = onNative(views.Profile)
export const SignInForm = onNative(views.SignInForm)
export const StepUpPrompt = onNative(views.StepUpPrompt)
