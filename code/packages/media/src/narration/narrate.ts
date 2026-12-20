/** From a beat's script to what the clock runs on: read by a voice when there is one, and as text when there isn't. */
import { Effect } from "effect"
import type { PlaybackPace, StageTimeline } from "../clock/schema.ts"
import { type StageScript, stageTimeline } from "../clock/timeline.ts"
import { type NarrationError, type NarrationTrack, Narrator } from "./port.ts"

export interface NarratedScript {
  readonly timeline: StageTimeline
  /** Left out when no voice could be had. The timeline is the text's own then. */
  readonly track?: NarrationTrack
}

export interface VoiceChoice {
  readonly voiceId: string
  readonly pace?: PlaybackPace
}

/** Reads a script aloud. The stage's cues come with the words as the voice says them. */
export const narrate = Effect.fn("narrate")(function* (script: StageScript, voice: VoiceChoice) {
  const narrator = yield* Narrator
  const track = yield* narrator.synthesize({ captions: script.captions, ...voice })
  const times = { words: track.wordTimings, durationMs: track.durationMs }
  const narrated: NarratedScript = { timeline: stageTimeline(script, times), track }
  return narrated
})

/** The same, for a beat that goes on without a voice. `onSilence` hears why there's none. */
export const narrateOrRead = (
  script: StageScript,
  voice: VoiceChoice,
  onSilence: (error: NarrationError) => Effect.Effect<void> = () => Effect.void
): Effect.Effect<NarratedScript, never, Narrator> =>
  narrate(script, voice).pipe(
    Effect.catchTag(["NarrationUnavailable", "NarrationRateLimited", "NarrationRejected"], (error) =>
      Effect.as(onSilence(error), { timeline: stageTimeline(script) })
    )
  )
