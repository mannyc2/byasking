import * as D1Store from "@tutor/d1/store"
import { Context, Effect, Layer } from "effect"

export type AuthDbError = D1Store.D1StoreError

/** The global directory database. */
export class AuthDb extends Context.Service<AuthDb, D1Store.D1Store>()("@tutor/auth/db/client/AuthDb") {
  /** What every database shares, whichever session it reads: query logging, Drizzle's cache and reactivity. */
  static readonly layerShared = D1Store.layerShared

  /**
   * The database on one D1 session, for as long as the scope. The caller opens the session from the request's
   * `x-d1-bookmark` so reads after a write see it, and builds {@link AuthDb.layerShared} once for all of them.
   */
  static readonly fromD1 = Effect.fn("AuthDb.fromD1")((database: D1Database) => D1Store.open(database))

  /** The database on the `D1Client` it is given. */
  static readonly layer = Layer.effect(AuthDb, D1Store.make).pipe(Layer.provide(D1Store.layerLogged))
}
