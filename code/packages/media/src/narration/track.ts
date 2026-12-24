/**
 * The tutor's words as they're heard. Text comes first (decision 4): a beat is whole without a voice, and a recording
 * only gives the same clock better times.
 */
import { Schema } from "effect"
import { WordTiming } from "../clock/schema.ts"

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
