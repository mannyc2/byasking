import { OAuthAuthorizationServer } from "@cloudflare/workers-oauth-provider"
import { Effect, Layer, Option, Schema } from "effect"
import { GlobalDatabase } from "../auth/d1Session.ts"
import { grantUses } from "../auth/grants.ts"
import { OAuthPlatform } from "../auth/oauthServer.ts"
import { AccountAccess, revokeAllGrants } from "../background/deleteAccount.ts"
import { WorkerConfig } from "../config.ts"
import { kvNamespace } from "../oauthStore.ts"
import { siteOrigin } from "../site.ts"
import { SourceUploads } from "./corpusIngestWorkflow.ts"
import { SignInRecords } from "./deleteAccountWorkflow.ts"

/** A statement D1 refused. Only a missing table is an answer (there is nothing in it); anything else is a defect. */
class D1Refused extends Schema.TaggedError<D1Refused, { readonly brand: unique symbol }>()("D1Refused", {
  cause: Schema.Defect()
}) {
  get missingTable() {
    return this.cause instanceof Error && this.cause.message.includes("no such table")
  }
}

/**
 * Better Auth's rows that name a user, in the tables its migrations make in the global database. A table that isn't
 * there (a stage that never signed anyone in) has nothing in it to delete.
 */
const deleteRows =
  (database: D1Database, table: "session" | "account" | "user", column: "userId" | "id") => (userId: string) =>
    Effect.tryPromise({
      try: () => database.prepare(`DELETE FROM "${table}" WHERE "${column}" = ?`).bind(userId).run(),
      catch: (cause) => new D1Refused({ cause })
    }).pipe(
      Effect.map((result) => result.meta.changes),
      Effect.catchTag("D1Refused", (error) => (error.missingTable ? Effect.succeed(0) : Effect.die(error.cause)))
    )

/** Every web session a user has, ended by deleting its row: Better Auth reads the primary, so none outlives this. */
const endSessionsOver = (database: D1Database) => deleteRows(database, "session", "userId")

/** The user's Better Auth records, the last that hold their address: sessions, linked accounts, then the user. */
export const signInRecordsOver = (database: D1Database) =>
  Layer.succeed(SignInRecords, {
    forget: (userId) =>
      Effect.forEach(
        [endSessionsOver(database), deleteRows(database, "account", "userId"), deleteRows(database, "user", "id")],
        (forget) => forget(userId),
        { concurrency: 1 }
      ).pipe(Effect.map((counts) => counts.reduce((sum, changes) => sum + changes, 0)))
  })

/**
 * Revokes a user's OAuth grants through the OAuth library's own helpers over the same store, and ends their web
 * sessions. Grants are read with the library's API, so their keys are never spelled out here.
 */
export const AccountAccessLive = Layer.effect(
  AccountAccess,
  Effect.gen(function* () {
    const { domain, stage } = yield* WorkerConfig
    const { kv } = yield* OAuthPlatform
    const database = yield* GlobalDatabase
    const origin = siteOrigin(domain, stage)
    const grants = new OAuthAuthorizationServer({ issuer: origin, resources: [`${origin}/mcp`] })
    return AccountAccess.of({
      // When each grant was last used goes with the grants: it names the user.
      revokeGrants: (userId) =>
        Effect.flatMap(Effect.context<never>(), (context) =>
          revokeAllGrants(grants.getOAuthApi({ OAUTH_KV: kvNamespace(kv, Effect.runPromiseWith(context)) }), userId)
        ).pipe(Effect.tap(() => grantUses(kv).forgetAll(userId))),
      endSessions: endSessionsOver(database)
    })
  })
)

/** The calls on an R2 bucket that keeping an upload, reading it and removing it need. */
export interface UploadBucket {
  readonly put: (key: string, value: Uint8Array) => Promise<unknown>
  readonly get: (key: string) => Promise<{ readonly arrayBuffer: () => Promise<ArrayBuffer> } | null>
  readonly delete: (key: string) => Promise<void>
}

/** Uploaded texts in an R2 bucket, read whole: an upload is at most a corpus, well within a Worker's memory. */
export const sourceUploadsOver = <E>(bucket: Effect.Effect<UploadBucket, E>) =>
  Layer.effect(
    SourceUploads,
    Effect.map(Effect.orDie(bucket), (r2) =>
      SourceUploads.of({
        write: (key, text) => Effect.asVoid(Effect.promise(() => r2.put(key, text))),
        read: (key) =>
          Effect.gen(function* () {
            const found = yield* Effect.promise(() => r2.get(key))
            if (found === null) return Option.none()
            return Option.some(new Uint8Array(yield* Effect.promise(() => found.arrayBuffer())))
          }),
        remove: (key) => Effect.promise(() => r2.delete(key))
      })
    )
  )
