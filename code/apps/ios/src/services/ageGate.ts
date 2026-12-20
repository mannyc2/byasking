/**
 * The age gate's answer, kept on this device so it isn't asked again at each sign-in, and told to the server once
 * someone is signed in (`POST /api/account/age-gate`). Only the month of birth is kept, never the day, and only
 * with the country it was given in. Each account that signs in here keeps its own.
 */
import { Context, Effect, Layer, Schema } from "effect"
import { HttpClient } from "effect/http"
import { Command, Query } from "effect/ui"
import { get, jsonCall, send, voidCall } from "./api.ts"
import { Me } from "./queries.ts"
import { Preferences, readSaved, writeSaved } from "./storage.ts"

export const AgeAnswer = Schema.Struct({
  birthYear: Schema.Int,
  birthMonth: Schema.Int,
  /** Where the phone is set to, as two letters: the law that applies there sets the age. */
  countryCode: Schema.String
})
export type AgeAnswer = typeof AgeAnswer.Type

/** The last answer given on this device, and each account's own once it signed in. */
const Kept = Schema.Struct({ last: Schema.NullOr(AgeAnswer), accounts: Schema.Record(Schema.String, AgeAnswer) })
type Kept = typeof Kept.Type

export const AGE_GATE_KEY = "age-gate"
const NONE: Kept = { last: null, accounts: {} }

/** Where the phone is set to be, as a region code. Tests set their own. */
export const DeviceRegion = Context.Reference<string | undefined>("@tutor/ios/services/ageGate/DeviceRegion", {
  defaultValue: () => regionOf(new Intl.DateTimeFormat().resolvedOptions().locale)
})

/** "en-GB" is GB. A locale with no region says nothing about where the learner is. */
export const regionOf = (locale: string): string | undefined => {
  const region = locale.split(/[-_]/u).find((part, i) => i > 0 && /^[A-Za-z]{2}$/u.test(part))
  return region?.toUpperCase()
}

/** "2009-04-17" as the month it's in. */
export const answerOf = (birth: string, countryCode: string | undefined): AgeAnswer | undefined => {
  const parts = /^\s*(\d{4})\D{1,2}(\d{1,2})/u.exec(birth)
  if (parts === null || countryCode === undefined) return undefined
  return { birthYear: Number(parts[1]), birthMonth: Number(parts[2]), countryCode }
}

const read = readSaved(Kept, AGE_GATE_KEY, NONE)

/** A call that reads and writes the kept answers, with the device's preferences it was built over. */
const keeping = <A extends ReadonlyArray<unknown>, B, R>(f: (...args: A) => Effect.Effect<B, never, R | Preferences>) =>
  Effect.map(
    Preferences,
    (preferences) =>
      (...args: A) =>
        Effect.provideService(f(...args), Preferences, preferences)
  )

/** Whether this device already passed the gate, so sign-in can start at the email. */
export class GetAgeAnswer extends Query.Service<GetAgeAnswer>()("tutor/ios/GetAgeAnswer", {
  success: Schema.NullOr(AgeAnswer),
  staleTime: "1 day"
}) {
  static readonly layer = this.toLayer(keeping(() => Effect.map(read, ({ last }) => last)))
}

/** Keeps a gate passed on this device, before anyone has signed in. */
export class KeepAgeAnswer extends Command.Service<KeepAgeAnswer>()("tutor/ios/KeepAgeAnswer", {
  args: { birth: Schema.String },
  mode: "switch",
  invalidates: () => [GetAgeAnswer]
}) {
  static readonly layer = this.toLayer(
    Effect.flatMap(DeviceRegion, (region) =>
      keeping(({ birth }: { readonly birth: string }) => {
        const answer = answerOf(birth, region)
        if (answer === undefined) return Effect.void
        return Effect.flatMap(read, (kept) => writeSaved(Kept, AGE_GATE_KEY, { ...kept, last: answer }))
      })
    )
  )
}

/**
 * Tells the server the age of whoever just signed in: their own answer from before, or else the one given here
 * just now, which becomes theirs. A server without the route, or one that can't be reached, changes nothing here.
 */
export class Attest extends Command.Service<Attest>()("tutor/ios/Attest", { mode: "switch" }) {
  static readonly layer = this.toLayer(
    Effect.flatMap(HttpClient.HttpClient, (http) =>
      keeping(() =>
        Effect.gen(function* () {
          const kept = yield* read
          const me = yield* jsonCall(Me, get("/api/me"))
          const account = me.email ?? "this account"
          const answer = kept.accounts[account] ?? kept.last
          if (answer === null) return
          yield* writeSaved(Kept, AGE_GATE_KEY, { ...kept, accounts: { ...kept.accounts, [account]: answer } })
          yield* voidCall(send("POST", "/api/account/age-gate", answer))
        }).pipe(Effect.ignore, Effect.provideService(HttpClient.HttpClient, http))
      )
    )
  )
}

export const AgeGateLive = Layer.mergeAll(GetAgeAnswer.layer, KeepAgeAnswer.layer, Attest.layer)
