import * as Cloudflare from "@alchemy.run/cloudflare"
import { Effect } from "effect"
import { durableObjectSql } from "./doSql.ts"
import { type KvBackend, KvTable, tableBackend } from "./oauthStore.ts"

/** A KV-shaped table in a SQLite-backed object, addressed by name. */
export class OAuthStore extends Cloudflare.DurableObject<OAuthStore, KvBackend>()("OAuthStore") {}

/** The OAuth library's storage. Sharding by user is the next step if one object ever becomes the bottleneck. */
export const OAUTH_STORE_NAME = "oauth"

/** Webhook endpoints and which reminders already went out, in an object of their own. */
export const NOTIFICATIONS_STORE_NAME = "notifications"

export default OAuthStore.make(
  Effect.gen(function* () {
    const state = yield* Cloudflare.DurableObjectState
    // oxlint-disable-next-line effecttsgo/return-effect-in-gen -- Alchemy runs the inner Effect once per activation
    return Effect.sync(() => tableBackend(new KvTable(durableObjectSql(state.raw.storage))))
  })
)
