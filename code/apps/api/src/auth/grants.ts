import type { GrantSummary, OAuthHelpers, OAuthResourceAuth } from "@cloudflare/workers-oauth-provider"
import { Cache, Clock, Data, DateTime, Effect, Option, Schema } from "effect"
import { SCOPES } from "@tutor/capability"
import type { Scope } from "@tutor/core"
import { Agent } from "@tutor/domain"
import type { KvBackend } from "../oauthStore.ts"

/** An agent that can reach a learner's courses, and when it was let in. */
export interface ConnectedAgent {
  readonly agent: Agent
  readonly createdAt: DateTime.Utc
}

/** One grant as the settings page lists it: the agent, where its access goes, what it may do and when it last did. */
export interface GrantView {
  readonly grantId: string
  readonly agent: Agent
  readonly host: string
  readonly scopes: ReadonlyArray<Scope>
  readonly lastUsedAt: DateTime.Utc | null
}

/**
 * What a grant's metadata says. `approveConsent` writes it, and the library hands it back untyped. Grants from before
 * the host was kept have none, and find it from their client.
 */
const isGrantNote = Schema.is(Schema.Struct({ agent: Agent, host: Schema.optionalKey(Schema.String) }))
const isScope = Schema.is(Schema.Literals(SCOPES))

/** The library types what we keep with a grant as `any`. It's read only through `isGrantNote`. */
type Grant = Omit<GrantSummary, "metadata"> & { readonly metadata: unknown }

/** A grant with less than this many seconds left is as good as gone by the time anyone reads about it. */
const LAST_SECONDS = 60

/** How long a grant's last use is kept: as long as a grant lives unused, so the note never outlives it for long. */
const USE_SECONDS = 30 * 86_400

/** Where a grant's access goes, as the consent page named it: the redirect's host, or the whole URI of a native app. */
export const hostOf = (uri: string): string => (URL.canParse(uri) ? new URL(uri).hostname || uri : uri)

/** Every grant of the user's, read to the last page, so nothing done to them moves the pages under the reading. */
export const allGrantsOf = Effect.fn("allGrantsOf")(function* (
  oauth: Pick<OAuthHelpers, "listUserGrants">,
  userId: string
) {
  const grants: Array<Grant> = []
  let cursor: string | undefined
  do {
    const from = cursor
    const page = yield* Effect.promise(() => oauth.listUserGrants(userId, from === undefined ? {} : { cursor: from }))
    grants.push(...page.items)
    cursor = page.cursor
  } while (cursor !== undefined)
  return grants
})

/** The user's grants that still let an agent in. Grants that have lapsed, or are about to, are left out. */
const liveGrantsOf = (oauth: Pick<OAuthHelpers, "listUserGrants">, userId: string) =>
  Effect.flatMap(Clock.currentTimeMillis, (millis) =>
    Effect.map(allGrantsOf(oauth, userId), (grants) =>
      grants.filter(({ expiresAt }) => expiresAt === undefined || expiresAt - millis / 1000 >= LAST_SECONDS)
    )
  )

/** The agents a user's grants let in. */
export const agentsOfGrants = Effect.fn("agentsOfGrants")(function* (
  oauth: Pick<OAuthHelpers, "listUserGrants">,
  userId: string
) {
  const grants = yield* liveGrantsOf(oauth, userId)
  return grants.flatMap(({ createdAt, metadata }): ReadonlyArray<ConnectedAgent> =>
    isGrantNote(metadata) ? [{ agent: metadata.agent, createdAt: DateTime.makeUnsafe(createdAt * 1000) }] : []
  )
})

/**
 * When each grant was last used, beside the library's own records in its store. The library keeps no such thing, so
 * each token check that gets through writes it down, under the user and the grant, and it lapses with the grant.
 */
export const grantUses = (kv: KvBackend) => {
  const keyOf = (userId: string, grantId: string) => `last-used:${userId}:${grantId}`
  return {
    record: (userId: string, grantId: string) =>
      Effect.flatMap(Clock.currentTimeMillis, (millis) =>
        kv.put(keyOf(userId, grantId), String(Math.floor(millis / 1000)), { expirationTtl: USE_SECONDS })
      ),
    lastUsed: (userId: string, grantId: string) =>
      Effect.map(kv.get(keyOf(userId, grantId)), (seconds) =>
        seconds === null ? null : DateTime.makeUnsafe(Number(seconds) * 1000)
      ),
    forget: (userId: string, grantId: string) => kv.delete(keyOf(userId, grantId)),
    /** Every note of the user's, for when their account goes. */
    forgetAll: (userId: string) =>
      Effect.flatMap(kv.list({ prefix: keyOf(userId, "") }), ({ keys }) =>
        Effect.forEach(keys, ({ name }) => kv.delete(name), { concurrency: 6, discard: true })
      )
  }
}
export type GrantUses = ReturnType<typeof grantUses>

/** A use of one user's grant: equal to every other use of it, so the cache below counts it once. */
class GrantUse extends Data.Class<{ readonly userId: string; readonly grantId: string }> {}

/** The user and grant an OAuth token was issued under: the library's tokens read `user:grant:secret`. */
const grantOf = ({ token, userId }: OAuthResourceAuth): GrantUse | undefined => {
  if (userId === undefined || !token.startsWith(`${userId}:`)) return undefined
  const [grantId] = token.slice(userId.length + 1).split(":")
  return grantId === undefined || grantId === "" ? undefined : new GrantUse({ userId, grantId })
}

/**
 * Writes down that a token was used, at most once in five minutes for each grant from each isolate, not on every call.
 * A note that can't be written is logged, and the call goes on.
 */
const useRecorder = Effect.fnUntraced(function* (uses: GrantUses) {
  const used = yield* Cache.make<GrantUse, void>({
    capacity: 10_000,
    timeToLive: "5 minutes",
    lookup: ({ grantId, userId }) =>
      uses
        .record(userId, grantId)
        .pipe(Effect.catchCause((cause) => Effect.logWarning("A grant's last use wasn't written down", cause)))
  })
  return (auth: OAuthResourceAuth): Effect.Effect<void> => {
    const use = grantOf(auth)
    return use === undefined ? Effect.void : Cache.get(used, use)
  }
})

/** Where an older grant's access goes, from its client: a metadata document's domain, or its first redirect. */
const clientHost = (oauth: Pick<OAuthHelpers, "lookupClient">, clientId: string) =>
  URL.canParse(clientId)
    ? Effect.succeed(new URL(clientId).hostname)
    : Effect.tryPromise({ try: () => oauth.lookupClient(clientId), catch: () => "UnknownClient" as const }).pipe(
        Effect.map((client) => Option.fromNullishOr(client?.redirectUris[0])),
        Effect.map(Option.match({ onNone: () => "", onSome: hostOf })),
        // A client that can't be looked up only leaves its host blank.
        Effect.orElseSucceed(() => "")
      )

/** The user's grants as the settings page lists them, each with when it was last used. */
const grantsOf = Effect.fn("grantsOf")(function* (
  oauth: Pick<OAuthHelpers, "listUserGrants" | "lookupClient">,
  uses: GrantUses,
  userId: string
) {
  const grants = yield* liveGrantsOf(oauth, userId)
  return yield* Effect.forEach(
    grants,
    ({ clientId, id, metadata, scope }) =>
      Effect.gen(function* () {
        if (!isGrantNote(metadata)) return []
        const host = metadata.host ?? (yield* clientHost(oauth, clientId))
        const lastUsedAt = yield* uses.lastUsed(userId, id)
        return [
          { grantId: id, agent: metadata.agent, host, scopes: scope.filter(isScope), lastUsedAt } satisfies GrantView
        ]
      }),
    { concurrency: 6 }
  ).pipe(Effect.map((views) => views.flat()))
})

/**
 * Revokes one of the user's grants, its tokens with it, and answers whether it was theirs. The grant is looked for
 * among the user's own, so nobody can revoke another's by naming it.
 */
const revokeOwnGrant = Effect.fn("revokeOwnGrant")(function* (
  oauth: Pick<OAuthHelpers, "listUserGrants" | "revokeGrant">,
  uses: GrantUses,
  userId: string,
  grantId: string
) {
  const owned = (yield* allGrantsOf(oauth, userId)).some(({ id }) => id === grantId)
  if (!owned) return false
  yield* Effect.promise(() => oauth.revokeGrant(grantId, userId))
  yield* uses.forget(userId, grantId)
  return true
})

/** The user's grants, read from the OAuth library's store, and the notes of their use kept beside them in its KV. */
export const grantBook = Effect.fnUntraced(function* (kv: KvBackend) {
  const uses = grantUses(kv)
  return {
    recordUse: yield* useRecorder(uses),
    grantsOf: (oauth: OAuthHelpers, userId: string) => grantsOf(oauth, uses, userId),
    revoke: (oauth: OAuthHelpers, userId: string, grantId: string) => revokeOwnGrant(oauth, uses, userId, grantId)
  }
})
