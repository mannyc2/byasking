import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Layer, Option, Redacted, Ref } from "effect"
import { Aead, SecureRandom } from "effect/crypto"
import { Base64Url } from "effect/encoding"
import { TestClock } from "effect/testing"
import { LearnerId } from "@tutor/domain"
import { LearnerObject, LiveSockets } from "../src/object.ts"
import { accountClient, accountPorts } from "../src/ports.ts"
import { SecretsKey, SecretsRepo } from "../src/repos/secrets.ts"
import {
  check,
  enroll,
  execute,
  key,
  LEARNER,
  openSession,
  principal,
  query,
  Recorded,
  TestLearner
} from "./support.ts"

const KEY = Redacted.make(`sk-ant-api03-${"q".repeat(60)}LAST`)
const OTHER = LearnerId.make("lrn_fedcba9876543210fedcba9876543210")

/** A learner object that has its key and knows its live sockets: it counts the ones it closes. */
const closed = Ref.makeUnsafe<ReadonlyArray<string>>([])
const Learner = TestLearner.pipe(
  Layer.provide(SecretsKey.layer(Redacted.make("test key-encryption key, long enough to mean it"))),
  Layer.provide(
    Layer.succeed(LiveSockets, {
      closeAll: (code, reason) =>
        Effect.as(
          Ref.update(closed, (all) => [...all, `${code} ${reason}`]),
          2
        )
    })
  )
)

/** Calls the object through JSON, as a Durable Object stub's structured clone would. */
const viaJson = (o: LearnerObject["Service"], method: string, wire: unknown) =>
  o.call(method, JSON.parse(JSON.stringify(wire))).pipe(Effect.map((r) => JSON.parse(JSON.stringify(r))))

/** The account client as the Worker uses it. */
const account = accountClient((method, wire) => LearnerObject.use((o) => viaJson(o, method, wire)))

/** A repo for `learnerId` over the test object's database, sealing with `secret`. */
const repoFor = (learnerId: LearnerId, secret = "test key-encryption key, long enough to mean it") =>
  SecretsRepo.make(learnerId).pipe(
    Effect.provide(
      Layer.mergeAll(
        SecretsKey.layer(Redacted.make(secret)),
        Aead.layerWebCrypto.pipe(Layer.provideMerge(SecureRandom.layerWebCrypto))
      )
    )
  )

const stored = query<{ name: string; ciphertext: string; iv: string; last_four: string }>(
  "SELECT name, ciphertext, iv, last_four FROM learner_secrets"
)

describe("the learner's secrets", () => {
  it.effect("are sealed at rest, with a fresh nonce each time, and show only their last four", () =>
    Effect.gen(function* () {
      const secrets = yield* repoFor(LEARNER)
      const first = yield* secrets.put("anthropic_api_key", KEY)
      expect(first.lastFour).toBe("LAST")
      const [row] = yield* stored
      expect(row?.ciphertext).not.toContain("sk-ant")
      expect(Base64Url.decode(row?.iv ?? "").pipe((r) => (r._tag === "Success" ? r.success.length : 0))).toBe(12)
      yield* secrets.put("anthropic_api_key", KEY)
      const [again] = yield* stored
      expect([again?.iv === row?.iv, again?.ciphertext === row?.ciphertext]).toEqual([false, false])
      expect(Option.map(yield* secrets.get("anthropic_api_key"), Redacted.value)).toEqual(
        Option.some(Redacted.value(KEY))
      )
      expect(yield* secrets.status("nothing_here")).toEqual(Option.none())
    }).pipe(Effect.provide(Learner))
  )

  it.effect("won't open once tampered with, under another key, or moved to another learner or name", () =>
    Effect.gen(function* () {
      const mine = yield* repoFor(LEARNER)
      yield* mine.put("anthropic_api_key", KEY)
      const [row] = yield* stored
      const sealed = row?.ciphertext ?? ""
      const unreadable = { _tag: "SecretUnreadable", secret: "anthropic_api_key" }

      expect(yield* Effect.flip((yield* repoFor(OTHER)).get("anthropic_api_key"))).toMatchObject(unreadable)
      expect(yield* Effect.flip((yield* repoFor(LEARNER, "another key")).get("anthropic_api_key"))).toMatchObject(
        unreadable
      )
      yield* query(`UPDATE learner_secrets SET name = 'other_key'`)
      expect(yield* Effect.flip(mine.get("other_key"))).toMatchObject({ secret: "other_key" })
      yield* query(`UPDATE learner_secrets SET name = 'anthropic_api_key'`)

      const flipped = `${sealed.at(0) === "A" ? "B" : "A"}${sealed.slice(1)}`
      yield* query(`UPDATE learner_secrets SET ciphertext = '${flipped}'`)
      expect(yield* Effect.flip(mine.get("anthropic_api_key"))).toMatchObject(unreadable)
      yield* query(`UPDATE learner_secrets SET ciphertext = 'not base64url!'`)
      expect(yield* Effect.flip(mine.get("anthropic_api_key"))).toMatchObject(unreadable)
    }).pipe(Effect.provide(Learner))
  )

  it.effect("cross the object's stub as the KeyVault, redacted both ways", () =>
    Effect.gen(function* () {
      const object = yield* LearnerObject
      const { vault } = accountPorts(
        accountClient((method, wire) => viaJson(object, method, wire)),
        principal
      )
      expect(yield* vault.keyStatus).toEqual({ configured: false, lastFour: null, updatedAt: null })
      yield* TestClock.setTime(Date.UTC(2026, 11, 19))
      const status = yield* vault.putAnthropicKey(KEY)
      expect(status).toEqual({
        configured: true,
        lastFour: "LAST",
        updatedAt: DateTime.makeUnsafe(Date.UTC(2026, 11, 19))
      })
      expect(yield* vault.keyStatus).toEqual(status)
      expect(Option.map(yield* vault.getAnthropicKey, Redacted.value)).toEqual(Option.some(Redacted.value(KEY)))
      expect(yield* vault.deleteAnthropicKey).toBe(true)
      expect(yield* vault.getAnthropicKey).toEqual(Option.none())
    }).pipe(Effect.provide(Learner))
  )
})

describe("the account's preferences", () => {
  it.effect("start as the learner's defaults and change only what a patch names", () =>
    Effect.gen(function* () {
      expect(yield* account.preferences({})).toEqual({
        timeZone: "UTC",
        nudgesEnabled: false,
        nudgeTime: "08:30",
        appearance: { theme: "light", motion: "device", pace: null }
      })
      const changed = yield* account.updatePreferences({
        timeZone: "Europe/Paris",
        nudgesEnabled: true,
        nudgeTime: "07:15",
        appearance: { theme: "dark" }
      })
      expect(changed).toEqual({
        timeZone: "Europe/Paris",
        nudgesEnabled: true,
        nudgeTime: "07:15",
        appearance: { theme: "dark", motion: "device", pace: null }
      })
      expect((yield* account.updatePreferences({ appearance: { pace: 250 } })).appearance.pace).toBe(250)
      expect(
        yield* Effect.flip(account.updatePreferences({ timeZone: "Mars/Olympus", nudgeTime: "09:00" }))
      ).toMatchObject({
        _tag: "TextRejected"
      })
      expect((yield* account.preferences({})).nudgeTime).toBe("07:15")
    }).pipe(Effect.provide(Learner))
  )
})

describe("a grade correction", () => {
  it.effect("records the learner's grade, keeps why, and answers a retry the same", () =>
    Effect.gen(function* () {
      yield* execute(1, enroll())
      const session = yield* openSession(2)
      yield* execute(3, check(session, { outcome: "wrong" }))
      const input = { eventId: key(10), checkId: key(3), outcome: "correct", reason: "My answer was right" } as const
      const corrected = yield* account.correctGrade({ principal, input })
      expect(corrected).toMatchObject({ checkId: key(10), from: "wrong", to: "correct" })
      expect(yield* account.correctGrade({ principal, input })).toEqual(corrected)
      expect(
        yield* query("SELECT correction_id, check_id, from_outcome, to_outcome, reason FROM grade_corrections")
      ).toEqual([
        {
          correction_id: key(10),
          check_id: key(3),
          from_outcome: "wrong",
          to_outcome: "correct",
          reason: "My answer was right"
        }
      ])
      const again = { eventId: key(11), checkId: key(3), outcome: "partial" } as const
      expect(yield* Effect.flip(account.correctGrade({ principal, input: again }))).toMatchObject({
        _tag: "UnknownCheck"
      })
      const reused = { ...input, outcome: "partial" } as const
      expect(yield* Effect.flip(account.correctGrade({ principal, input: reused }))).toMatchObject({
        _tag: "WriteRefused"
      })
    }).pipe(Effect.provide(Learner))
  )
})

describe("deleting the learner's data", () => {
  it.effect("wipes every row at once, clears the alarm, closes their sockets, and can run again", () =>
    Effect.gen(function* () {
      yield* execute(1, enroll())
      const session = yield* openSession(2)
      yield* execute(3, check(session))
      yield* account.putSecret({ name: "anthropic_api_key", value: KEY })
      const next = yield* account.wake({})
      expect(Option.map(next, ({ reason }) => reason)).toEqual(Option.some("review_due"))
      expect(Option.isSome(yield* Ref.get((yield* Recorded).alarm))).toBe(true)

      const wiped = yield* account.wipeAll({})
      expect(wiped).toEqual({ tables: expect.any(Number), sockets: 2 })
      expect(wiped.tables).toBeGreaterThan(10)
      const tables = yield* query<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%' AND name NOT LIKE '\\_%' ESCAPE '\\'"
      )
      for (const { name } of tables) expect([name, yield* query(`SELECT * FROM ${name}`)]).toEqual([name, []])
      expect(yield* query("SELECT count(*) AS n FROM __drizzle_migrations")).toEqual([{ n: 3 }])
      expect(yield* Ref.get((yield* Recorded).alarm)).toEqual(Option.none())
      expect(yield* account.wipeAll({})).toEqual({ tables: wiped.tables, sockets: 2 })
      expect((yield* Ref.get(closed)).at(-1)).toBe("4410 account deleted")
    }).pipe(Effect.provide(Learner))
  )
})
