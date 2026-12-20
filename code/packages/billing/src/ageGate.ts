/**
 * The age gate. Below a country's age of digital consent, a child can't agree to their own account: COPPA in the US,
 * and GDPR Article 8 as each member state set it. The answer is worked out from a birth month and dropped: only the
 * outcome, the country and the age it was held against are ever kept, for anyone.
 */
import { Context, DateTime, Duration, Effect, Layer, Option, Schema } from "effect"
import type { LearnerId } from "@tutor/domain"
import { BillingRepo } from "./db/repo.ts"

/** An ISO 3166-1 alpha-2 code, or `EU` for someone in the Union whose member state isn't known. */
export const CountryCode = Schema.String.check(
  Schema.isPattern(/^[A-Z]{2}$/u, { message: "it isn't a two-letter country code such as US" })
)

/** GDPR's own age, where a member state set no lower one. Also ours for any country not listed. */
export const DEFAULT_CONSENT_AGE = 16

/**
 * The age of digital consent by country, checked 2026-12-20. Denmark went from 13 to 15 on 2024-01-01 (L 79 A, 2023-24).
 * A country with a single age has it here; everywhere else gets {@link DEFAULT_CONSENT_AGE}, the strictest in the EU.
 */
const CONSENT_AGES: Readonly<Record<string, number>> = {
  US: 13,
  GB: 13,
  // EU member states.
  AT: 14,
  BE: 13,
  BG: 14,
  CY: 14,
  CZ: 15,
  DE: 16,
  DK: 15,
  EE: 13,
  ES: 14,
  FI: 13,
  FR: 15,
  GR: 15,
  HR: 16,
  HU: 16,
  IE: 16,
  IT: 14,
  LT: 14,
  LU: 16,
  LV: 13,
  MT: 13,
  NL: 16,
  PL: 16,
  PT: 13,
  RO: 16,
  SE: 13,
  SI: 15,
  SK: 16
}

/** The EU writes Greece as EL and the UK as UK, so both are read as their ISO codes. */
const ALIASES: Readonly<Record<string, string>> = { EL: "GR", UK: "GB" }

export const consentAgeIn = (countryCode: string): number => {
  const code = ALIASES[countryCode] ?? countryCode
  return (Object.hasOwn(CONSENT_AGES, code) ? CONSENT_AGES[code] : undefined) ?? DEFAULT_CONSENT_AGE
}

/** What the gate asks. A year and a month are enough, so no day is ever asked for. */
export const AgeQuestion = Schema.Struct({
  birthYear: Schema.Int.check(Schema.isBetween({ minimum: 1900, maximum: 2200 })),
  birthMonth: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 12 })),
  countryCode: CountryCode
})
export type AgeQuestion = typeof AgeQuestion.Type

const held = { countryCode: CountryCode, consentAge: Schema.Int }
export const AgeDecision = Schema.TaggedUnion({
  /** Old enough to agree to their own account. */
  Allowed: held,
  /** A parent or guardian has to agree first. */
  ParentalConsentRequired: held
})
export type AgeDecision = typeof AgeDecision.Type

/** What is kept of an answer. */
export const AgeAttestation = Schema.Struct({ decision: AgeDecision, decidedAt: Schema.DateTimeUtcFromString })
export type AgeAttestation = typeof AgeAttestation.Type

/**
 * Whether someone born in that month may agree for themselves now. Only the month is known, so a birthday counts from
 * the month after it: nobody is let in up to a month early, and no one waits longer than that.
 */
export const evaluateAge = ({ birthMonth, birthYear, countryCode }: AgeQuestion, now: DateTime.Utc): AgeDecision => {
  const { month, year } = DateTime.toPartsUtc(now)
  const age = year - birthYear - (month > birthMonth ? 0 : 1)
  const consentAge = consentAgeIn(countryCode)
  return { _tag: age >= consentAge ? "Allowed" : "ParentalConsentRequired", countryCode, consentAge }
}

/** How long a refusal stands, so going back and typing another year doesn't get round it. */
export const REFUSAL_STANDS = Duration.hours(24)

/** Asks the age question and keeps its outcome. */
export class AgeGate extends Context.Service<
  AgeGate,
  {
    /** Decides, keeps the outcome and answers with it. While a refusal stands, the answer is that refusal. */
    readonly attest: (learnerId: LearnerId, question: AgeQuestion) => Effect.Effect<AgeAttestation>
    readonly current: (learnerId: LearnerId) => Effect.Effect<Option.Option<AgeAttestation>>
  }
>()("@tutor/billing/ageGate") {
  static readonly layer = Layer.effect(
    AgeGate,
    Effect.gen(function* () {
      const repo = yield* BillingRepo

      const attest = Effect.fn("AgeGate.attest")(function* (learnerId: LearnerId, question: AgeQuestion) {
        const now = yield* DateTime.now
        const standing = Option.filter(
          yield* repo.attestationOf(learnerId),
          ({ decidedAt, decision }) =>
            decision._tag === "ParentalConsentRequired" &&
            DateTime.isGreaterThan(DateTime.addDuration(decidedAt, REFUSAL_STANDS), now)
        )
        if (Option.isSome(standing)) return standing.value
        const attestation: AgeAttestation = { decision: evaluateAge(question, now), decidedAt: now }
        yield* repo.saveAttestation(learnerId, attestation)
        return attestation
      })

      return AgeGate.of({ attest, current: repo.attestationOf })
    })
  )
}
