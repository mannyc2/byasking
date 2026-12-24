/** How an app looks where it's opened, kept there as well as with the account: the theme, and whether things move. */
import { MotionChoice, ThemeChoice } from "@tutor/core/capabilities/settings"
import { Schema } from "effect"

export const Look = Schema.Struct({ theme: ThemeChoice, motion: MotionChoice })
export type Look = typeof Look.Type

/** Light, as decision 4 asks: dark only ever on request. */
export const DEFAULT_LOOK: Look = { theme: "light", motion: "device" }
