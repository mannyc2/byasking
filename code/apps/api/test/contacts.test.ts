import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer, Option } from "effect"
import { AccountDirectory } from "@tutor/auth"
import { directoryD1 } from "@tutor/auth/db/memory"
import { LearnerId } from "@tutor/domain"
import { learnerContactsOver } from "../src/contacts.ts"
import { directoryOver, LearnerContacts } from "../src/services.ts"
import { CryptoLive } from "../src/testing/bindings.ts"

describe("LearnerContacts", () => {
  it.effect("finds a learner's address through their account, and none once it's gone", () => {
    const { d1 } = directoryD1()
    // Better Auth makes this table in the same database. Only these columns are read.
    void d1.exec(`CREATE TABLE "user" (id TEXT PRIMARY KEY, email TEXT NOT NULL)`)
    void d1.exec(`INSERT INTO "user" VALUES ('user_1', 'ada@tutor.test'), ('user_2', 'bob@tutor.test')`)
    return Effect.gen(function* () {
      const { learnerId } = yield* (yield* AccountDirectory).ensureLearner({ userId: "user_1", jurisdiction: "g" })
      const { emailOf } = yield* LearnerContacts
      expect(yield* emailOf(learnerId)).toEqual(Option.some("ada@tutor.test"))
      expect(yield* emailOf(LearnerId.make(`lrn_${"0".repeat(32)}`))).toEqual(Option.none())
      void d1.exec(`DELETE FROM "user" WHERE id = 'user_1'`)
      expect(yield* emailOf(learnerId)).toEqual(Option.none())
    }).pipe(Effect.provide(Layer.merge(directoryOver(d1), learnerContactsOver(d1)).pipe(Layer.provide(CryptoLive))))
  })
})
