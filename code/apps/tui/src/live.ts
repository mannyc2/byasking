/** The session's I/O, with the terminal's token on its live socket. */
import { livePath, SessionFeed } from "@tutor/client/stage"
import { Effect, Option, Redacted } from "effect"
import { Auth } from "./auth.ts"
import { Server } from "./config.ts"

export const SessionFeedLive = SessionFeed.layerSocket(
  Effect.gen(function* () {
    const auth = yield* Auth
    const { socketOrigin } = yield* Server
    return (courseId) =>
      Effect.map(auth.token, (token) => ({
        url: `${socketOrigin}${livePath(courseId)}`,
        ...(Option.isNone(token) ? {} : { headers: { authorization: `Bearer ${Redacted.value(token.value)}` } })
      }))
  })
)
