/**
 * Reading the tutor's words aloud. Text comes first (decision 4): a beat is whole without a voice, and a voice only
 * gives the same clock better times. So whoever asks for one has to say what happens when there isn't any.
 */
import { Context, type Effect, ErrorReporter, Schema } from "effect"
import { PlaybackPace, WordTiming } from "../clock/schema.ts"

export const NarrationRequest = Schema.Struct({
  captions: Schema.Array(Schema.String).check(Schema.isMinLength(1)),
  /** The voice, by the name its provider gives it. */
  voiceId: Schema.String.check(Schema.isMinLength(1)),
  /**
   * How fast the voice is asked to read. 1 when it's left out, which is right for anything a learner plays: the player
   * changes speed by itself, and every speed asked for here is another recording to pay for.
   */
  pace: Schema.optionalKey(PlaybackPace)
})
export type NarrationRequest = typeof NarrationRequest.Type

export const NarrationTrack = Schema.Struct({
  /** Where the sound is, or the sound itself. A track with neither is read in silence, at the pace of its words. */
  audioUrl: Schema.optionalKey(Schema.String),
  audioBase64: Schema.optionalKey(Schema.String),
  mimeType: Schema.optionalKey(Schema.String),
  durationMs: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)),
  wordTimings: Schema.Array(WordTiming),
  cacheKey: Schema.String
})
export type NarrationTrack = typeof NarrationTrack.Type

export const isVoiced = ({ audioBase64, audioUrl }: NarrationTrack): boolean =>
  audioUrl !== undefined || audioBase64 !== undefined

const brand = { provider: Schema.String }
type Branded = { readonly brand: unique symbol }

/** The provider can't be reached, is having trouble, or turned our key down. Ours to fix, so it's reported. */
export class NarrationUnavailable extends Schema.TaggedError<NarrationUnavailable, Branded>()("NarrationUnavailable", {
  ...brand,
  reason: Schema.Literals(["unreachable", "timedOut", "failing", "badKey", "noCredit", "badReply"]),
  /** The kind of failure underneath. Never the failure itself: it holds the request, and the request holds our key. */
  detail: Schema.optionalKey(Schema.String)
}) {
  override get message() {
    const said = {
      unreachable: "couldn't be reached. Fix: check the network, then ask again.",
      timedOut: "took too long to answer. Fix: ask again, or send fewer captions at once.",
      failing: "answered with an error of its own. Fix: ask again in a few minutes.",
      badKey: "turned the API key down. Fix: check the key and what it's allowed to do.",
      noCredit: "has run out of credit. Fix: add some to the account the key is for.",
      badReply: "sent something that isn't the sound we asked for. Fix: check the model and the format it's asked for."
    }
    return `No voice: ${this.provider} ${said[this.reason]}`
  }
}

/** Too many at once. It passes, so it isn't reported. */
export class NarrationRateLimited extends Schema.TaggedError<NarrationRateLimited, Branded>()("NarrationRateLimited", {
  ...brand,
  retryInSeconds: Schema.Int
}) {
  override readonly [ErrorReporter.ignore] = true
  override get message() {
    return `No voice yet: ${this.provider} has had too many requests. Fix: ask again in ${this.retryInSeconds} seconds.`
  }
}

/** The request itself can't be read aloud: it's too long, or names a voice that isn't there. */
export class NarrationRejected extends Schema.TaggedError<NarrationRejected, Branded>()("NarrationRejected", {
  ...brand,
  why: Schema.String
}) {
  override readonly [ErrorReporter.ignore] = true
  override get message() {
    return `No voice: ${this.provider} won't read this. ${this.why}`
  }
}

export const NarrationError = Schema.Union([NarrationUnavailable, NarrationRateLimited, NarrationRejected])
export type NarrationError = typeof NarrationError.Type

export class Narrator extends Context.Service<
  Narrator,
  {
    /** What it goes by: "ElevenLabs". */
    readonly provider: string
    readonly synthesize: (request: NarrationRequest) => Effect.Effect<NarrationTrack, NarrationError>
  }
>()("@tutor/media/narration/port/Narrator") {}
