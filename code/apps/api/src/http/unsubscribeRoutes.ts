import { Effect, Layer, Option } from "effect"
import { HttpRouter, HttpServerRequest } from "effect/http"
import { AccountDirectory } from "@tutor/auth"
import { DirectoryMiddleware } from "../auth/d1Session.ts"
import { UnsubscribeTokens } from "../mail.ts"
import { escape, pageResponse } from "../pages.ts"
import { Learners } from "../services.ts"

const notice = (title: string, message: string, status = 200) =>
  pageResponse(
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>${escape(title)}</title>` +
      `<h1>${escape(title)}</h1><p>${escape(message)}</p></html>`,
    { status }
  )

/**
 * GET or POST /api/unsubscribe?token=: turns the learner's reminders off, from the link in one of them, with no sign-in.
 * Mail clients POST it (RFC 8058). The token only ever does this, so a link that is forwarded can do no more.
 */
const unsubscribe = Effect.gen(function* () {
  const request = yield* HttpServerRequest.HttpServerRequest
  const token = new URL(request.originalUrl, "https://tutor").searchParams.get("token") ?? ""
  const learnerId = yield* (yield* UnsubscribeTokens).verify(token)
  if (Option.isNone(learnerId)) {
    return notice("That link didn't work", "Turn reminders off in Settings instead.", 400)
  }
  const row = yield* (yield* AccountDirectory).findByLearnerId(learnerId.value)
  if (Option.isSome(row)) {
    yield* (yield* Learners).object(row.value).updatePreferences({ nudgesEnabled: false })
  }
  return notice("Reminders are off", "You won't get review reminders by email. Turn them on again in Settings.")
})

/** One-click unsubscribe. It answers a mail client and a browser with a page, so it isn't one of the typed API's. */
export const UnsubscribeRoutes = Layer.mergeAll(
  HttpRouter.add("GET", "/api/unsubscribe", unsubscribe),
  HttpRouter.add("POST", "/api/unsubscribe", unsubscribe)
).pipe(Layer.provide(DirectoryMiddleware.layer))
