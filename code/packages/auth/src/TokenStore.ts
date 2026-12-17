import { Context, DateTime, Effect, Layer, Schema } from "effect"
import * as SqlClient from "effect/sql/SqlClient"
import type { SqlError } from "effect/sql/SqlError"
import { Principal } from "@tutor/core"
import { mintToken, sha256Hex, tokenKind } from "./tokens.ts"

export type Agent = Principal["agent"]
export type Scope = Principal["scopes"][number]

export interface PersonalTokenRow {
  readonly id: string
  readonly name: string
  readonly agent: Agent
  readonly prefix: string
  readonly lastFour: string
  readonly scopes: ReadonlyArray<Scope>
  readonly createdAt: string
  readonly expiresAt: string | null
  readonly lastUsedAt: string | null
}

export interface CreatedToken extends PersonalTokenRow {
  /** Shown once, never stored. */
  readonly token: string
}

const decodePrincipal = Schema.decodeUnknownSync(Principal)
const DAY = 86_400_000
/** last_used_at is written at most this often, so reads stay reads. */
const TOUCH_EVERY = 3_600_000
export const DEFAULT_EXPIRY_DAYS = 90

const iso = (ms: number) => new Date(ms).toISOString()

export class TokenStore extends Context.Service<TokenStore, {
  readonly ensureAccount: (a: { id: string; email: string; timeZone?: string }) => Effect.Effect<void, SqlError>
  readonly timeZoneOf: (accountId: string) => Effect.Effect<string, SqlError>
  readonly setTimeZone: (accountId: string, timeZone: string) => Effect.Effect<void, SqlError>
  readonly create: (a: {
    accountId: string
    name: string
    agent: Agent
    scopes: ReadonlyArray<Scope>
    /** null means no expiry, which the settings page warns about. */
    expiresInDays?: number | null
  }) => Effect.Effect<CreatedToken, SqlError>
  readonly list: (accountId: string) => Effect.Effect<ReadonlyArray<PersonalTokenRow>, SqlError>
  readonly revoke: (accountId: string, tokenId: string) => Effect.Effect<boolean, SqlError>
  /** The principal for a personal token, or null for any token that is malformed, unknown, revoked or expired. */
  readonly authenticate: (token: string) => Effect.Effect<Principal | null, SqlError>
}>()("tutor/auth/TokenStore") {
  static readonly layer = Layer.effect(
    TokenStore,
    Effect.gen(function*() {
      const sql = yield* SqlClient.SqlClient
      const nowMs = Effect.map(DateTime.now, DateTime.toEpochMillis)

      const toRow = (r: any): PersonalTokenRow => ({
        id: r.id,
        name: r.name,
        agent: r.agent,
        prefix: r.prefix,
        lastFour: r.last_four,
        scopes: JSON.parse(r.scopes),
        createdAt: r.created_at,
        expiresAt: r.expires_at ?? null,
        lastUsedAt: r.last_used_at ?? null
      })

      return TokenStore.of({
        ensureAccount: ({ id, email, timeZone }) =>
          Effect.gen(function*() {
            const now = yield* nowMs
            yield* sql`INSERT INTO accounts (id, email, time_zone, created_at)
              VALUES (${id}, ${email}, ${timeZone ?? "UTC"}, ${iso(now)})
              ON CONFLICT(id) DO UPDATE SET email = excluded.email`
          }),
        timeZoneOf: (accountId) =>
          Effect.map(
            sql<{ time_zone: string }>`SELECT time_zone FROM accounts WHERE id = ${accountId}`,
            (rows) => rows[0]?.time_zone ?? "UTC"
          ),
        setTimeZone: (accountId, timeZone) =>
          Effect.asVoid(sql`UPDATE accounts SET time_zone = ${timeZone} WHERE id = ${accountId}`),
        create: ({ accountId, name, agent, scopes, expiresInDays }) =>
          Effect.gen(function*() {
            const now = yield* nowMs
            const minted = yield* Effect.promise(() => mintToken("stp"))
            const days = expiresInDays === undefined ? DEFAULT_EXPIRY_DAYS : expiresInDays
            const row = {
              id: `tok_${crypto.randomUUID()}`,
              name,
              agent,
              prefix: minted.prefix,
              lastFour: minted.lastFour,
              scopes,
              createdAt: iso(now),
              expiresAt: days === null ? null : iso(now + days * DAY),
              lastUsedAt: null
            }
            yield* sql`INSERT INTO personal_tokens
              (id, account_id, name, agent, hash, prefix, last_four, scopes, created_at, expires_at)
              VALUES (${row.id}, ${accountId}, ${name}, ${agent}, ${minted.hash}, ${row.prefix},
                ${row.lastFour}, ${JSON.stringify(scopes)}, ${row.createdAt}, ${row.expiresAt})`
            return { ...row, token: minted.token }
          }),
        list: (accountId) =>
          Effect.map(
            sql`SELECT * FROM personal_tokens WHERE account_id = ${accountId} AND revoked_at IS NULL
              ORDER BY created_at DESC`,
            (rows) => rows.map(toRow)
          ),
        revoke: (accountId, tokenId) =>
          Effect.gen(function*() {
            const now = yield* nowMs
            const rows = yield* sql`UPDATE personal_tokens SET revoked_at = ${iso(now)}
              WHERE id = ${tokenId} AND account_id = ${accountId} AND revoked_at IS NULL RETURNING id`
            return rows.length > 0
          }),
        authenticate: (token) =>
          Effect.gen(function*() {
            if (tokenKind(token) !== "stp") return null
            const hash = yield* Effect.promise(() => sha256Hex(token))
            const now = yield* nowMs
            const rows = yield* sql<any>`SELECT t.*, a.time_zone FROM personal_tokens t
              JOIN accounts a ON a.id = t.account_id
              WHERE t.hash = ${hash} AND t.revoked_at IS NULL`
            const r = rows[0]
            if (!r) return null
            if (r.expires_at && Date.parse(r.expires_at) <= now) return null
            if (!r.last_used_at || Date.parse(r.last_used_at) < now - TOUCH_EVERY) {
              yield* sql`UPDATE personal_tokens SET last_used_at = ${iso(now)} WHERE id = ${r.id}`
            }
            return decodePrincipal({
              learnerId: r.account_id,
              tokenId: r.id,
              client: "personal",
              agent: r.agent,
              scopes: JSON.parse(r.scopes),
              timeZone: r.time_zone
            })
          })
      })
    })
  )
}
