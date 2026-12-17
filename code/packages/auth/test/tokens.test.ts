import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { TestClock } from "effect/testing"
import * as D1Client from "@effect/sql-d1/D1Client"
import { GLOBAL_MIGRATIONS, mintToken, tokenKind, TokenStore } from "../src/index.ts"
import { fakeD1 } from "./fakeD1.ts"

const setup = () => {
  const db = fakeD1()
  for (const m of GLOBAL_MIGRATIONS) db.exec(m.sql)
  return TokenStore.layer.pipe(Layer.provide(D1Client.layer({ db })))
}

describe("token format", () => {
  it("mints tokens that pass their own checksum, and refuses a changed character", async () => {
    const { token, prefix, lastFour, hash } = await mintToken("stp")
    expect(token).toMatch(/^stp_[0-9A-Za-z]{36}$/)
    expect(tokenKind(token)).toBe("stp")
    expect(prefix).toBe(token.slice(0, 8))
    expect(lastFour).toBe(token.slice(-4))
    expect(hash).toHaveLength(64)
    const flipped = token.slice(0, 10) + (token[10] === "a" ? "b" : "a") + token.slice(11)
    expect(tokenKind(flipped)).toBeNull()
    expect(tokenKind("stp_short")).toBeNull()
  })
})

describe("TokenStore", () => {
  it.effect("authenticates a personal token, then not after revoke", () =>
    Effect.gen(function*() {
      const store = yield* TokenStore
      yield* store.ensureAccount({ id: "acct_1", email: "a@example.com", timeZone: "America/New_York" })
      const created = yield* store.create({
        accountId: "acct_1", name: "Laptop", agent: "claude_code", scopes: ["tutor:read", "tutor:write"]
      })
      const p = yield* store.authenticate(created.token)
      expect(p).toMatchObject({
        learnerId: "acct_1", tokenId: created.id, client: "personal", agent: "claude_code",
        scopes: ["tutor:read", "tutor:write"], timeZone: "America/New_York"
      })
      expect((yield* store.list("acct_1"))[0]).toMatchObject({ name: "Laptop", lastFour: created.token.slice(-4) })
      expect(yield* store.authenticate(created.token.slice(0, -1) + "x")).toBeNull()
      expect(yield* store.revoke("acct_2", created.id)).toBe(false)
      expect(yield* store.revoke("acct_1", created.id)).toBe(true)
      expect(yield* store.authenticate(created.token)).toBeNull()
    }).pipe(Effect.provide(setup())) as Effect.Effect<void, unknown>)

  it.effect("expires a token after 90 days by default", () =>
    Effect.gen(function*() {
      const store = yield* TokenStore
      yield* store.ensureAccount({ id: "acct_1", email: "a@example.com" })
      const created = yield* store.create({ accountId: "acct_1", name: "CI", agent: "other", scopes: ["tutor:read"] })
      yield* TestClock.adjust("89 days")
      expect(yield* store.authenticate(created.token)).not.toBeNull()
      yield* TestClock.adjust("2 days")
      expect(yield* store.authenticate(created.token)).toBeNull()
    }).pipe(Effect.provide(setup())) as Effect.Effect<void, unknown>)
})

describe("generated files", () => {
  it("keeps the migration files in step with the schema", async () => {
    const { readFileSync } = await import("node:fs")
    for (const m of GLOBAL_MIGRATIONS) {
      expect(readFileSync(new URL(`../migrations/${m.name}.sql`, import.meta.url), "utf8")).toBe(m.sql.trimStart())
    }
  })
})
