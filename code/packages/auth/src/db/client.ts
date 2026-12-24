import * as D1Store from "@tutor/d1/store"
import { Context, Effect, Layer } from "effect"

export type AuthDbError = D1Store.D1StoreError

/** The global directory database. */
export class AuthDb extends Context.Service<AuthDb, D1Store.D1Store>()("@tutor/auth/db/client/AuthDb") {
  /** What a database on any session needs: Drizzle's cache and reactivity. A request's queries aren't logged. */
  static readonly layerShared = D1Store.layerQuiet

  /**
   * The database on one D1 session, for as long as the scope. The caller opens the session from the request's
   * `x-d1-bookmark` so reads after a write see it, and builds {@link AuthDb.layerShared} once for all of them.
   */
  static readonly fromD1 = Effect.fn("AuthDb.fromD1")((database: D1Database) => D1Store.open(database))

  /** The database behind a D1 binding, for work outside a request. Its queries are logged. */
  static readonly layerD1 = (database: D1Database) =>
    Layer.effect(AuthDb, D1Store.open(database)).pipe(Layer.provide(D1Store.layerLogged))
}
