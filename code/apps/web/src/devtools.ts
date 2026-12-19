import { DevTools } from "@effect/ui-devtools"
import { Effect, Layer } from "effect"
import { MessageLog } from "effect/ui"

/** The last messages every component took, readable in the console as `messageLog.entries()`. */
const log = MessageLog.makeMemory({ size: 5_000 })

/** For `vite dev` only: the inspector overlay, and the same log in the console. main.ts loads this file only then. */
export const DevToolsLive = MessageLog.fanout([
  DevTools.layer({ position: "BottomRight" }),
  Layer.succeed(MessageLog.MessageLog, log)
]).pipe(Layer.tap(() => Effect.sync(() => Object.assign(globalThis, { messageLog: log }))))
