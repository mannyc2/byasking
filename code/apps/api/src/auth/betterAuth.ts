import { BetterAuth } from "@alchemy.run/better-auth"
import { magicLink } from "better-auth/plugins"
import { DateTime, Effect, Option } from "effect"
import { HttpServerRequest } from "effect/http"
import { inWorker } from "../bindings.ts"
import { type Mailer, magicLinkMail } from "../mail.ts"
import { type SignedInUser, WebAccounts } from "../services.ts"

const requestHeaders = Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) => new Headers(headers))

/** Better Auth's settings, all but the database and the secret. */
export const webAuthOptions = (
  origin: string,
  sendMagicLink: (link: { readonly email: string; readonly url: string }) => Promise<void>
) => ({
  basePath: "/auth",
  baseURL: origin,
  // The form at /sign-in checks where a request came from, the Turnstile answer and the limits before it asks for a
  // link. This path would mail one without any of that.
  disabledPaths: ["/sign-in/magic-link"],
  advanced: {
    // The prefix is the browser's promise that this host set the cookie: secure, for every path, and with no domain, so
    // another stage's subdomain can't plant one. `useSecureCookies` would put `__Secure-` in front and undo that.
    useSecureCookies: false,
    cookiePrefix: "__Host-tutor",
    defaultCookieAttributes: { secure: true, httpOnly: true, sameSite: "lax" as const, path: "/" }
  },
  plugins: [
    // Better Auth calls this with Promises. A failed send rejects, so the sign-in request fails with it.
    magicLink({ expiresIn: 600, disableSignUp: false, sendMagicLink })
  ]
})

/** Who a session is for, and when it began. One whose start can't be read is no session. */
export const signedInUser = ({
  session,
  user
}: {
  readonly session: { readonly createdAt: Date }
  readonly user: { readonly id: string; readonly email: string }
}): Option.Option<SignedInUser> =>
  Option.map(DateTime.make(session.createdAt), (signedInAt) => ({ id: user.id, email: user.email, signedInAt }))

/**
 * Web sign-in by emailed link, on the global D1 database. Better Auth reads through the plain binding, which always goes
 * to the primary, so a session that was just revoked is never found on a replica.
 */
export const makeWebAccounts = Effect.fnUntraced(function* (origin: string, mailer: Mailer["Service"]) {
  const run = Effect.runPromiseWith(yield* Effect.context<never>())
  const auth = yield* BetterAuth(
    webAuthOptions(origin, ({ email, url }) => run(mailer.send(magicLinkMail(email, url))))
  )
  return WebAccounts.of({
    currentUser: requestHeaders.pipe(
      Effect.flatMap((headers) => auth.getSession(headers)),
      Effect.withErrorReporting,
      // A session that can't be read is no session.
      Effect.orElseSucceed(() => null),
      Effect.map((session) => Option.flatMap(Option.fromNullishOr(session), signedInUser)),
      inWorker
    ),
    sendMagicLink: ({ callbackPath, email }) =>
      requestHeaders.pipe(
        Effect.flatMap((headers) => auth.api.signInMagicLink({ body: { email, callbackURL: callbackPath }, headers })),
        Effect.orDie,
        Effect.asVoid,
        inWorker
      ),
    routes: Effect.scoped(Effect.orDie(auth.fetch)).pipe(inWorker)
  })
})
