import { livePath } from "@tutor/client/stage"
import { SessionFeed } from "@tutor/client/stage"
import { ApiClient } from "@tutor/core/client"
import { Effect, Layer } from "effect"

/** The session's I/O, with its live socket on the page's own origin. */
export const SessionFeedLive = SessionFeed.layerSocket(
  Effect.succeed((courseId) =>
    Effect.sync(() => {
      const { host, protocol } = globalThis.location
      return { url: `${protocol === "https:" ? "wss" : "ws"}://${host}${livePath(courseId)}` }
    })
  )
).pipe(Layer.provide(ApiClient.layer))
