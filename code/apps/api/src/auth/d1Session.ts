import { Context, Effect, Layer, Option, Result } from "effect"
import { SecureRandom } from "effect/crypto"
import { HttpRouter, HttpServerRequest, HttpServerResponse } from "effect/http"
import { AccountDirectory, AuthDb } from "@tutor/auth"
import type { User } from "../services.ts"

/** Carries how far a client's view of D1 has got, so a read after its own write never lands on an older replica. */
export const BOOKMARK_HEADER = "x-d1-bookmark"
const FIRST = "first-unconstrained"
/** D1's bookmarks are dash-separated hex. Anything else starts a fresh session instead of reaching D1. */
const BOOKMARK = /^[0-9a-f]{1,32}(-[0-9a-f]{1,32}){1,7}$/i
const MAX_BOOKMARK = 128
const isBookmark = (sent: string) => sent.length <= MAX_BOOKMARK && BOOKMARK.test(sent)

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
  // oxlint-disable-next-line typescript/no-deprecated -- the binding's type still asks for it, and nothing here calls it
  dump: () => database.dump()
})

/** A session from where the client had got to. D1 can refuse a bookmark that is too old, and then a fresh one will do. */
const openSession = (database: D1Database, sent: string | undefined) =>
  sent === undefined || !isBookmark(sent)
    ? Effect.sync(() => database.withSession(FIRST))
    : Effect.sync(() =>
        Result.getOrElse(
          Result.try(() => database.withSession(sent)),
          () => database.withSession(FIRST)
        )
      )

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
        const session = yield* openSession(database, request.headers[BOOKMARK_HEADER])
        const response = yield* Effect.provideService(effect, D1Session, sessionDatabase(database, session))
        const bookmark = session.getBookmark()
        // A 101 holds a live socket and has to go back untouched.
        return bookmark !== null && response.status !== 101 && isApiPath(request.url)
          ? HttpServerResponse.setHeader(response, BOOKMARK_HEADER, bookmark)
          : response
      })
  )
)

/**
 * The account directory, read and written through this request's D1 session. Only the part that holds the session is
 * made per request; randomness, query logging and the rest are the isolate's.
 */
export const DirectoryMiddleware = HttpRouter.middleware<{ provides: AccountDirectory }>()(
  Effect.gen(function* () {
    const shared = Context.merge(
      yield* Layer.build(AuthDb.layerShared),
      yield* Effect.context<SecureRandom.SecureRandom>()
    )
    const directoryOn = (database: D1Database) =>
      AccountDirectory.make.pipe(
        Effect.provideServiceEffect(AuthDb, AuthDb.fromD1(database)),
        Effect.provideContext(shared)
      )
    return (effect) => Effect.provideServiceEffect(effect, AccountDirectory, Effect.flatMap(D1Session, directoryOn))
  })
).combine(D1SessionMiddleware)

/**
 * The signed-in user's learner, made on first use. Someone who asked for the EU at sign-in has theirs already: the link
 * in their mail made it there on its way back (`SignInRoutes`). Anyone else's is made wherever is nearest.
 */
export const learnerOf = Effect.fn("learnerOf")(function* ({ id: userId }: User) {
  const directory = yield* AccountDirectory
  const known = yield* directory.findByUserId(userId)
  return Option.isSome(known) ? known.value : yield* directory.ensureLearner({ userId, jurisdiction: "g" })
}, Effect.orDie)
