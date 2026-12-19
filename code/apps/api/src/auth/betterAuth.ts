import { BetterAuth } from "@alchemy.run/better-auth"
import { magicLink } from "better-auth/plugins"
import { RuntimeContext } from "alchemy/RuntimeContext"
import { Effect, Option } from "effect"
import { HttpServerRequest } from "effect/http"
import { type Mailer, magicLinkMail } from "../mail.ts"
import { WebAccounts } from "../services.ts"

const requestHeaders = Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) => new Headers(headers))

/**
 * Web sign-in by emailed link, on the global D1 database. Better Auth reads through the plain binding, which always goes
 * to the primary, so a session that was just revoked is never found on a replica.
 */
export const makeWebAccounts = Effect.fnUntraced(function*(origin: string, mailer: Mailer["Service"]) {
  const auth = yield* BetterAuth({
    basePath: "/auth",
    baseURL: origin,
    advanced: { useSecureCookies: true, cookiePrefix: "__Host-tutor" },
    plugins: [magicLink({
      expiresIn: 600,
      disableSignUp: false,
      // Better Auth calls this with Promises. A failed send rejects, so the sign-in request fails with it.
      sendMagicLink: ({ email, url }) => Effect.runPromise(mailer.send(magicLinkMail(email, url)))
    })]
  })
  return WebAccounts.of({
    currentUser: requestHeaders.pipe(
      Effect.flatMap((headers) => auth.getSession(headers)),
      Effect.withErrorReporting,
      // A session that can't be read is no session.
      Effect.orElseSucceed(() => null),
      Effect.map((session) => Option.map(Option.fromNullishOr(session), ({ user }) => ({ id: user.id, email: user.email }))),
      Effect.provide(RuntimeContext.phantom)
    ),
    sendMagicLink: ({ callbackPath, email }) =>
      requestHeaders.pipe(
        Effect.flatMap((headers) => auth.api.signInMagicLink({ body: { email, callbackURL: callbackPath }, headers })),
        Effect.orDie,
        Effect.asVoid,
        Effect.provide(RuntimeContext.phantom)
      ),
    routes: Effect.scoped(Effect.orDie(auth.fetch)).pipe(Effect.provide(RuntimeContext.phantom))
  })
})
