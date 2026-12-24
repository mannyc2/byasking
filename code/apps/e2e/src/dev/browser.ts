import { Context, Effect, Layer, Option, Result } from "effect"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import * as Socket from "effect/socket/Socket"
import { AppRoutes } from "@tutor/api/app"
import { Learners } from "@tutor/api/services"
import { type LiveSocket, readLiveRequest } from "@tutor/learner-store"
import type { learnerObjects } from "@tutor/api/testing/learnerObjects"
import { ORIGIN } from "../stackLayer.ts"
import { enterPath } from "./signIn.ts"

/** Every route the Worker answers, as one request to them is. */
export const api = HttpRouter.toHttpEffect(AppRoutes)
export type Api = Effect.Success<typeof api>

/** The request as Node has it, whose socket a page's upgrade needs. */
const Incoming = Context.Reference<Option.Option<HttpServerRequest.HttpServerRequest>>("@tutor/e2e/dev/Incoming", {
  defaultValue: () => Option.none()
})

/**
 * The origin a request was sent to. An agent, the terminal and the phone are at the site's own address, which is all the
 * OAuth library answers to. A browser is at the page's: the dev server stands behind Vite, and behind whatever brings
 * Vite to the developer's browser, and neither says what address that was, but the browser does when it says a call is
 * from the same site. For a socket it doesn't say, and the page's word is taken: there's only made-up data here.
 */
const originOf = ({ headers }: HttpServerRequest.HttpServerRequest) => {
  const site = headers["sec-fetch-site"]
  const own = site === "same-origin" || (site === undefined && headers.upgrade !== undefined)
  if (own && headers.origin?.startsWith("http") === true) return headers.origin
  return site === undefined ? ORIGIN : `http://${headers.host ?? "localhost"}`
}

/**
 * Hands each request to the API as Cloudflare would, with its full address. Asking for a sign-in link follows it at
 * once, since there's no inbox to open.
 */
export const fromBrowser = <E, R>(app: Effect.Effect<HttpServerResponse.HttpServerResponse, E, R>) =>
  Effect.gen(function* () {
    const incoming = yield* HttpServerRequest.HttpServerRequest
    const web = yield* HttpServerRequest.toWeb(incoming)
    const address = new URL(incoming.url, originOf(incoming))
    const posted = incoming.method === "POST" && address.pathname === "/sign-in"
    const form = posted ? new URLSearchParams(yield* Effect.promise(() => web.clone().text())) : undefined
    const request = HttpServerRequest.fromWeb(new Request(address, web))
    const answer = yield* app.pipe(
      Effect.provideService(HttpServerRequest.HttpServerRequest, request),
      Effect.provideService(Incoming, Option.some(incoming))
    )
    const email = form?.get("email")?.trim() ?? ""
    return posted && answer.status === 200 && email.includes("@")
      ? HttpServerResponse.empty({
          status: 303,
          headers: { location: enterPath(email, form?.get("return_to") ?? "/") }
        })
      : answer
  })

/** Learners whose live pages are real sockets, held until the page goes, as their Durable Object would hold them. */
export const liveLearners = (objects: ReturnType<typeof learnerObjects>) =>
  Layer.succeed(Learners, {
    object: ({ learnerId }) => objects.object(learnerId),
    live: ({ learnerId }, forwarded) =>
      Effect.gen(function* () {
        const { pages } = objects.host(learnerId)
        const asked = readLiveRequest(
          new URL(forwarded.originalUrl),
          (name) => forwarded.headers[name] ?? null,
          pages.size
        )
        const incoming = yield* Incoming
        if (Result.isFailure(asked)) {
          const { message, status } = asked.failure
          return HttpServerResponse.jsonUnsafe({ error: "refused", message }, { status })
        }
        if (Option.isNone(incoming)) return HttpServerResponse.empty({ status: 426 })
        const socket = yield* incoming.value.upgrade
        const { write } = yield* socket.writer
        const page: LiveSocket = {
          send: (data) => Effect.ignore(write(data)),
          // SAFETY: the attachment as the hub reads it back, which it checks before it uses it.
          deserializeAttachment: <T>() => asked.success as T
        }
        const pull = yield* Socket.readerString(socket)
        yield* Effect.acquireRelease(
          Effect.sync(() => pages.add(page)),
          () => Effect.sync(() => pages.delete(page))
        )
        // A page says nothing here. Its socket closing is what ends this.
        yield* Effect.ignore(Effect.forever(pull))
        return HttpServerResponse.empty()
      }).pipe(Effect.scoped, Effect.orDie)
  })
