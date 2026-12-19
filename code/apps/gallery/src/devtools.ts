import { DevTools } from "@effect/ui-devtools"

/** The inspector overlay, for `vite dev` only. main.ts loads this file only then. */
export const DevToolsLive = DevTools.layer({ position: "BottomRight" })
