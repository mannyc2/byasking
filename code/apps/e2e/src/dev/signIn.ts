import { Clock, DateTime, Effect, Layer, Option } from "effect"
import { HttpServerRequest, HttpServerResponse } from "effect/http"
import { safeReturn } from "@tutor/api/auth/signInRoutes"
import { WebSessions } from "@tutor/api/auth/stepUp"
import { type User, WebAccounts } from "@tutor/api/services"
import { type globalDatabase, USERS } from "../directory.ts"

/** Holds who signed in and when. It says so itself, so a browser stays signed in when the server starts again. */
const COOKIE = "tutor_dev"
const ENTER = "/auth/dev/sign-in"

/** Anyone with an address may sign in. One nobody has used before is a new learner. */
const userOf = (email: string): User =>
  Object.values(USERS).find((user) => user.email === email) ?? { id: `user_${email}`, email }

/** The address that signs a browser in as `email`, then goes to `to`: what the link in a sign-in mail would do. */
export const enterPath = (email: string, to = "/") => `${ENTER}?${new URLSearchParams({ email, to })}`

export const cookieFor = (email: string, at: number) => `${COOKIE}=${encodeURIComponent(`${email} ${at}`)}`

const signedIn = Effect.map(HttpServerRequest.HttpServerRequest, ({ headers }) => {
  const held = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(headers.cookie ?? "")?.[1]
  const [email = "", at] = decodeURIComponent(held ?? "").split(" ")
  return email.includes("@") ? Option.some({ user: userOf(email), at: Number(at) }) : Option.none()
})

const cookieLine = (value: string, seconds: number) => `${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}`

/** Signing in with no mail and no Better Auth: a cookie, and the rows the rest of the API reads about who signed in. */
export const devSignIn = (global: ReturnType<typeof globalDatabase>) =>
  Layer.mergeAll(
    Layer.succeed(WebAccounts, {
      currentUser: Effect.map(
        signedIn,
        Option.map(({ at, user }) => {
          global.recordSignIn(user, at)
          return user
        })
      ),
      sendMagicLink: () => Effect.void,
      routes: Effect.gen(function* () {
        const { url } = yield* HttpServerRequest.HttpServerRequest
        const { pathname, searchParams } = new URL(url, "https://tutor")
        if (pathname === ENTER) {
          const cookie = cookieFor(searchParams.get("email") ?? "", yield* Clock.currentTimeMillis)
          return HttpServerResponse.empty({
            status: 303,
            headers: { location: safeReturn(searchParams.get("to") ?? "/"), "set-cookie": cookieLine(cookie, 604_800) }
          })
        }
        return pathname === "/auth/sign-out"
          ? HttpServerResponse.jsonUnsafe({ success: true }, { headers: { "set-cookie": cookieLine(`${COOKIE}=`, 0) } })
          : HttpServerResponse.empty({ status: 404 })
      })
    }),
    Layer.succeed(WebSessions, {
      startedAt: Effect.map(
        signedIn,
        Option.flatMap(({ at }) => DateTime.make(at))
      )
    })
  )
