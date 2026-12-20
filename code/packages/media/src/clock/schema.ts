/**
 * One clock for everything in a beat. The tutor's words, the marks on the stage, the steps of a code morph and the
 * steps of a diagram are all cues on the same line of milliseconds, so seeking to a moment shows all of them as they
 * were then, whether a voice is reading or not.
 */
import { StageCue } from "@tutor/domain/beat"
import { Schema } from "effect"

const Index = Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
const Ms = Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0))

/** When one word is said. */
export const WordTiming = Schema.Struct({
  /** Its place among the words of every caption, from 0. */
  wordIndex: Index,
  word: Schema.String,
  startMs: Ms,
  endMs: Ms,
  captionIndex: Index
})
export type WordTiming = typeof WordTiming.Type

const at = { atMs: Ms }
/** One thing that happens at a moment. `step` counts from 0, which is the first picture. */
export const TimelineCue = Schema.TaggedUnion({
  Word: { ...at, wordIndex: Index, captionIndex: Index },
  /** A part of the scene is marked or shown. */
  Stage: { ...at, cue: StageCue },
  /** A code morph goes to one of its steps. */
  Morph: { ...at, step: Index },
  /** A diagram's story goes to one of its pictures: an index into its `ids`. */
  Diagram: { ...at, step: Index }
})
export type TimelineCue = typeof TimelineCue.Type

/** A mark or a part that comes with a word, as a beat has it. */
export type BeatCue = typeof StageCue.Type

export const StageTimeline = Schema.Struct({
  words: Schema.Array(WordTiming),
  /** In the order they happen. */
  cues: Schema.Array(TimelineCue),
  durationMs: Ms
})
export type StageTimeline = typeof StageTimeline.Type

export const paces = [0.75, 1, 1.25, 1.5, 2] as const
export const PlaybackPace = Schema.Literals(paces)
export type PlaybackPace = typeof PlaybackPace.Type

export const ClockStatus = Schema.Literals(["idle", "playing", "paused", "ended"])
export type ClockStatus = typeof ClockStatus.Type

export const StageClockState = Schema.Struct({
  status: ClockStatus,
  positionMs: Ms,
  durationMs: Ms,
  pace: PlaybackPace,
  /** The words still come out, with no voice. */
  muted: Schema.Boolean,
  reducedMotion: Schema.Boolean,
  /** The word being said, or the last one said. -1 before the first, so one more than this is how many are out. */
  currentWordIndex: Schema.Int.check(Schema.isGreaterThanOrEqualTo(-1)),
  currentMorphStep: Index,
  currentDiagramStep: Index
})
export type StageClockState = typeof StageClockState.Type
