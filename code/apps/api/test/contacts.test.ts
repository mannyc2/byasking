import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import * as D1Client from "@effect/sql-d1/D1Client"
import { AccountDirectory, AuthDb } from "@tutor/auth"
import { LearnerId } from "@tutor/domain"
import { learnerContactsOver } from "../src/contacts.ts"
import { LearnerContacts } from "../src/services.ts"
import { CryptoLive } from "../src/testing/bindings.ts"
import { directoryD1 } from "./support/harness.ts"

describe("LearnerContacts", () => {
  it.effect("finds a learner's address through their account, and none once it's gone", () => {
    const { d1 } = directoryD1()
    // Better Auth makes this table in the same database. Only these columns are read.
    void d1.exec(`CREATE TABLE "user" (id TEXT PRIMARY KEY, email TEXT NOT NULL)`)
    void d1.exec(`INSERT INTO "user" VALUES ('user_1', 'ada@tutor.test'), ('user_2', 'bob@tutor.test')`)
    const Directory = AccountDirectory.layer.pipe(
      Layer.provide(AuthDb.layer),
      Layer.provide(D1Client.layer({ db: d1 })),
      Layer.provide(CryptoLive)
    )
    return Effect.gen(function* () {
      const { learnerId } = yield* (yield* AccountDirectory).ensureLearner({ userId: "user_1", jurisdiction: "g" })
      const { emailOf } = yield* LearnerContacts
      expect(yield* emailOf(learnerId)).toEqual(Option.some("ada@tutor.test"))
      expect(yield* emailOf(LearnerId.make(`lrn_${"0".repeat(32)}`))).toEqual(Option.none())
      void d1.exec(`DELETE FROM "user" WHERE id = 'user_1'`)
      expect(yield* emailOf(learnerId)).toEqual(Option.none())
    }).pipe(Effect.provide(Layer.merge(Directory, learnerContactsOver(d1))))
  })
})
