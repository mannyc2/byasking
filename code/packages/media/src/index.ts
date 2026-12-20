/**
 * Code that changes a step at a time, a voice that reads the tutor's words, and the one clock both run on. Nothing
 * here needs a host. The browser's player is apart, at `@tutor/media/audioWeb`.
 */
export * from "./clock/machine.ts"
export * from "./clock/schema.ts"
export * from "./clock/stageClock.ts"
export * from "./clock/timeline.ts"
export {
  alignAudioTimings,
  estimateWordTimings,
  fitTimings,
  lengthOf,
  type SpokenWord,
  wordsIn
} from "./clock/timings.ts"
export * from "./morph/answer.ts"
export { type MorphPlanOptions, planMorphTransition } from "./morph/diff.ts"
export * from "./morph/examples.ts"
export { slotColumns } from "./morph/parts.ts"
export * from "./morph/schema.ts"
export { type CodeToken, lex, tokenize, tokenizeLines } from "./morph/tokenize.ts"
export * from "./morph/transition.ts"
export * from "./narration/adapters.ts"
export { NarrationCache, narrationKey, type SpokenAs, spokenText } from "./narration/cache.ts"
export { metronomeTrack } from "./narration/metronome.ts"
export { mp3DurationMs } from "./narration/mp3.ts"
export * from "./narration/narrate.ts"
export * from "./narration/player.ts"
export * from "./narration/port.ts"
