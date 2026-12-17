import * as Cloudflare from "@alchemy.run/cloudflare"
import { DateTime, Effect } from "effect"
import { fromDurableObjectStorage } from "@tutor/learner-store"
import { KvTable, type ListOptions, type ListResult, type PutOptions } from "./oauthStore.ts"

export interface OAuthStoreShape {
  readonly get: (key: string) => Effect.Effect<string | null>
  readonly getWithMetadata: (key: string) => Effect.Effect<{ value: string | null; metadata: unknown }>
  readonly put: (key: string, value: string, options?: PutOptions) => Effect.Effect<void>
  readonly delete: (key: string) => Effect.Effect<void>
  readonly list: (options?: ListOptions) => Effect.Effect<ListResult>
}

/** The OAuth library's storage: one SQLite-backed object, addressed by the name "oauth". */
export class OAuthStore extends Cloudflare.DurableObject<OAuthStore, OAuthStoreShape>()("OAuthStore") {}

/** The single instance's name. Sharding by user is the next step if one object ever becomes the bottleneck. */
export const OAUTH_STORE_NAME = "oauth"

const nowSeconds = Effect.map(DateTime.now, (now) => DateTime.toEpochMillis(now) / 1000)

export default OAuthStore.make(
  Effect.gen(function*() {
    const state = yield* Cloudflare.DurableObjectState
    return Effect.sync(() => {
      const table = new KvTable(fromDurableObjectStorage(state.raw.storage as any))
      return {
        get: (key: string) => Effect.map(nowSeconds, (now) => table.get(key, now)),
        getWithMetadata: (key: string) => Effect.map(nowSeconds, (now) => table.getWithMetadata(key, now)),
        put: (key: string, value: string, options?: PutOptions) => Effect.map(nowSeconds, (now) => table.put(key, value, options, now)),
        delete: (key: string) => Effect.sync(() => table.delete(key)),
        list: (options?: ListOptions) => Effect.map(nowSeconds, (now) => table.list(options, now))
      }
    })
  })
)
