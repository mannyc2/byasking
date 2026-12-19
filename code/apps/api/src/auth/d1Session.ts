import { Context, Effect, Layer, Option } from "effect"
import { SecureRandom } from "effect/crypto"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import * as D1Client from "@effect/sql-d1/D1Client"
import { AccountDirectory, AuthDb } from "@tutor/auth"
import type { User } from "../services.ts"

/** Carries how far a client's view of D1 has got, so a read after its own write never lands on an older replica. */
export const BOOKMARK_HEADER = "x-d1-bookmark"
const FIRST = "first-unconstrained"
/** D1's bookmarks are dash-separated hex. Anything else starts a fresh session instead of reaching D1. */
const BOOKMARK = /^[0-9a-f]+(-[0-9a-f]+){1,7}$/i

/** The global D1 binding. */
export class GlobalDatabase extends Context.Service<GlobalDatabase, D1Database>()(
  "@tutor/api/auth/d1Session/GlobalDatabase"
) {}

/** This request's D1 session: every query on it sees the ones before it. */
export class D1Session extends Context.Service<D1Session, D1Database>()("@tutor/api/auth/d1Session") {}

/** A session in the binding's shape, for clients that take a whole database. They use only prepare and batch. */
const sessionDatabase = (database: D1Database, session: D1DatabaseSession): D1Database => ({
  prepare: (query) => session.prepare(query),
  batch: (statements) => session.batch(statements),
  exec: (query) => database.exec(query),
  withSession: (constraint) => database.withSession(constraint),
  dump: () => database.dump()
})

const isApiPath = (url: string) => new URL(url, "https://tutor").pathname.startsWith("/api/")

/**
 * Opens one D1 session for the request from its bookmark header, and sends the newer bookmark back on `/api/*`. It is a
 * header and not a cookie, so only the web app's own calls carry it and pages stay cacheable.
 */
export const D1SessionMiddleware = HttpRouter.middleware<{ provides: D1Session }>()(
  Effect.map(
    GlobalDatabase,
    (database) => (effect) =>
      Effect.gen(function* () {
        const request = yield* HttpServerRequest.HttpServerRequest
        const sent = request.headers[BOOKMARK_HEADER]
        const session = database.withSession(sent !== undefined && BOOKMARK.test(sent) ? sent : FIRST)
        const response = yield* Effect.provideService(effect, D1Session, sessionDatabase(database, session))
        const bookmark = session.getBookmark()
        // A 101 holds a live socket and has to go back untouched.
        return bookmark !== null && response.status !== 101 && isApiPath(request.url)
          ? HttpServerResponse.setHeader(response, BOOKMARK_HEADER, bookmark)
          : response
      })
  )
)

/** The account directory, read and written through this request's D1 session. */
export const DirectoryMiddleware = HttpRouter.middleware<{ provides: AccountDirectory }>()(
  Effect.map(
    SecureRandom.SecureRandom,
    (random) => (effect) =>
      Effect.gen(function* () {
        const directory = AccountDirectory.layer.pipe(
          Layer.provide(AuthDb.layer),
          Layer.provide(D1Client.layer({ db: yield* D1Session })),
          Layer.provide(Layer.succeed(SecureRandom.SecureRandom, random)),
          Layer.orDie
        )
        // oxlint-disable-next-line effecttsgo/strict-effect-provide -- built anew for each request, over its D1 session
        return yield* Effect.provide(effect, directory)
      })
  )
).combine(D1SessionMiddleware)

/** The signed-in user's learner, made on first use. Nobody is asked yet where their data should live, so it's global. */
export const learnerOf = Effect.fn("learnerOf")(function* ({ id: userId }: User) {
  const directory = yield* AccountDirectory
  const known = yield* directory.findByUserId(userId)
  return Option.isSome(known) ? known.value : yield* directory.ensureLearner({ userId, jurisdiction: "g" })
}, Effect.orDie)
