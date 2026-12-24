import * as D1Store from "@tutor/d1/store"
import { Context, Layer } from "effect"

/** Billing's database. */
export class BillingDb extends Context.Service<BillingDb, D1Store.D1Store>()("@tutor/billing/db/client/BillingDb") {
  /** The database on the `D1Client` it is given. */
  static readonly layer = Layer.effect(BillingDb, D1Store.make).pipe(Layer.provide(D1Store.layerLogged))

  /** The database behind a D1 binding. Its queries aren't logged: their values name learners and Stripe's customers. */
  static readonly layerD1 = (database: D1Database) =>
    Layer.effect(BillingDb, D1Store.open(database)).pipe(Layer.provide(D1Store.layerQuiet))
}
