import { describe, expect, it } from "@effect/vitest"
import { DateTime, Effect, Exit, Layer, Option, Schema } from "effect"
import { TestClock } from "effect/testing"
import { AgeQuestion } from "@tutor/core/capabilities/billing"
import { AgeGate, consentAgeIn, evaluateAge } from "../src/ageGate.ts"
import { BillingDb } from "../src/db/client.ts"
import { BillingDbMemory } from "../src/db/memory.ts"
import { BillingRepo } from "../src/db/repo.ts"
import { ageAttestations } from "../src/db/schema.ts"
import { ada, NOON } from "./support/world.ts"

const december = DateTime.makeUnsafe("2026-12-20T12:00:00Z")
/** Whether someone who turned `age` last month is let in. */
const admits = (countryCode: string, age: number) =>
  evaluateAge({ birthYear: 2026 - age, birthMonth: 11, countryCode }, december)._tag === "Allowed"

describe("the age of digital consent", () => {
  it("is 13 in the US, and what each member state set in the EU", () => {
    const ages = {
      13: ["US", "GB", "BE", "EE", "FI", "LV", "MT", "PT", "SE"],
      14: ["AT", "BG", "CY", "ES", "IT", "LT"],
      15: ["CZ", "DK", "FR", "GR", "SI"],
      16: ["DE", "HR", "HU", "IE", "LU", "NL", "PL", "RO", "SK"]
    }
    for (const [age, countries] of Object.entries(ages)) {
      for (const country of countries) expect(consentAgeIn(country), country).toBe(Number(age))
    }
    // All 27 member states, with the US and the UK.
    expect(Object.values(ages).flat()).toHaveLength(27 + 2)
  })

  it("is 16 for the EU at large and anywhere not listed", () => {
    for (const country of ["EU", "XX", "BR", "toString"]) expect(consentAgeIn(country), country).toBe(16)
    expect([consentAgeIn("EL"), consentAgeIn("UK")]).toEqual([15, 13])
  })
})

describe("evaluateAge", () => {
  it("lets in from the country's age and not a year before", () => {
    for (const [country, age] of [
      ["US", 13],
      ["ES", 14],
      ["FR", 15],
      ["DE", 16],
      ["EU", 16]
    ] as const) {
      expect(admits(country, age), `${country} ${age}`).toBe(true)
      expect(admits(country, age - 1), `${country} ${age - 1}`).toBe(false)
    }
  })

  it("counts a birthday from the month after it, since the day isn't known", () => {
    const born = (birthMonth: number) => evaluateAge({ birthYear: 2013, birthMonth, countryCode: "US" }, december)._tag
    expect([born(11), born(12)]).toEqual(["Allowed", "ParentalConsentRequired"])
    const nextMonth = DateTime.makeUnsafe("2027-01-01T00:00:00Z")
    expect(evaluateAge({ birthYear: 2013, birthMonth: 12, countryCode: "US" }, nextMonth)._tag).toBe("Allowed")
  })

  it("refuses a birth in the future", () => {
    expect(evaluateAge({ birthYear: 2030, birthMonth: 1, countryCode: "US" }, december)._tag).toBe(
      "ParentalConsentRequired"
    )
  })

  it("takes a year, a month and a country code, and no day", () => {
    const decode = Schema.decodeUnknownExit(AgeQuestion)
    const asked = { birthYear: 2010, birthMonth: 4, countryCode: "US" }
    expect(Exit.isSuccess(decode(asked))).toBe(true)
    for (const bad of [{ birthMonth: 13 }, { birthYear: 10 }, { countryCode: "usa" }, { birthYear: "2010" }]) {
      expect(Exit.isFailure(decode({ ...asked, ...bad })), JSON.stringify(bad)).toBe(true)
    }
    expect(Object.keys(AgeQuestion.fields)).toEqual(["birthYear", "birthMonth", "countryCode"])
  })
})

describe("AgeGate", () => {
  const Gate = AgeGate.layer.pipe(Layer.provide(BillingRepo.layer), Layer.provideMerge(BillingDbMemory))
  const child = { birthYear: 2015, birthMonth: 6, countryCode: "US" }
  const adult = { birthYear: 1990, birthMonth: 6, countryCode: "US" }
  const attest = (question: AgeQuestion) => AgeGate.use((gate) => gate.attest(ada, question))

  it.effect("keeps the outcome and never the birth date, refused or not", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOON * 1000)
      const { db } = yield* BillingDb
      expect((yield* attest(child)).decision).toEqual({
        _tag: "ParentalConsentRequired",
        countryCode: "US",
        consentAge: 13
      })
      const rows = yield* db.select().from(ageAttestations)
      expect(rows).toEqual([
        {
          learnerId: ada,
          outcome: "ParentalConsentRequired",
          countryCode: "US",
          consentAge: 13,
          decidedAt: NOON * 1000
        }
      ])
      expect(JSON.stringify(rows)).not.toContain("2015")
    }).pipe(Effect.provide(Gate))
  )

  it.effect("stands by a refusal for a day, so typing another year doesn't get round it", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOON * 1000)
      yield* attest(child)
      yield* TestClock.adjust("23 hours")
      expect((yield* attest(adult)).decision._tag).toBe("ParentalConsentRequired")
      yield* TestClock.adjust("2 hours")
      expect((yield* attest(adult)).decision._tag).toBe("Allowed")
      const current = yield* AgeGate.use((gate) => gate.current(ada))
      expect(Option.getOrUndefined(current)?.decision._tag).toBe("Allowed")
    }).pipe(Effect.provide(Gate))
  )
})
