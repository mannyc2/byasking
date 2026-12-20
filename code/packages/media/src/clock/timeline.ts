/** Puts a beat's words and everything that comes with them on one line of milliseconds. */
import type { CodeMorphSpec } from "../morph/schema.ts"
import type { BeatCue, StageTimeline, TimelineCue, WordTiming } from "./schema.ts"
import { estimateWordTimings, lengthOf, wordsIn } from "./timings.ts"

/** Goes to a step once this many words are out, counted over every caption. 0 is before the first. */
export interface StepCue {
  readonly word: number
  readonly step: number
}

export interface StageScript {
  readonly captions: ReadonlyArray<string>
  /** Marks and parts that come with a word, as a beat has them. */
  readonly stage?: ReadonlyArray<BeatCue>
  readonly morph?: ReadonlyArray<StepCue>
  /** Steps of an Effect Diagram story: 0 is its first picture, and 1 is its first step. */
  readonly diagram?: ReadonlyArray<StepCue>
}

/** A voice's own times, or none for text at reading pace. */
export interface TimelineTimes {
  readonly words?: ReadonlyArray<WordTiming>
  /** The whole length, when a voice goes on after its last word. */
  readonly durationMs?: number
}

const momentOf = (words: ReadonlyArray<WordTiming>, word: number): number =>
  word <= 0 ? 0 : (words[Math.min(word, words.length) - 1]?.startMs ?? 0)

export const stageTimeline = (script: StageScript, times: TimelineTimes = {}): StageTimeline => {
  const words = times.words ?? estimateWordTimings(script.captions)
  const cues: ReadonlyArray<TimelineCue> = [
    ...words.map(({ captionIndex, startMs, wordIndex }) => ({
      _tag: "Word" as const,
      atMs: startMs,
      wordIndex,
      captionIndex
    })),
    ...(script.stage ?? []).map((cue) => ({ _tag: "Stage" as const, atMs: momentOf(words, cue.word), cue })),
    ...(script.morph ?? []).map(({ step, word }) => ({ _tag: "Morph" as const, atMs: momentOf(words, word), step })),
    ...(script.diagram ?? []).map(({ step, word }) => ({ _tag: "Diagram" as const, atMs: momentOf(words, word), step }))
  ]
  // Two at the same moment keep the order they were written in.
  return {
    words,
    cues: cues.toSorted((a, b) => a.atMs - b.atMs),
    durationMs: Math.max(lengthOf(words), times.durationMs ?? 0)
  }
}

/** A code morph told by its own captions: each step comes with the first word of its caption. */
export const morphScript = ({ steps }: Pick<CodeMorphSpec, "steps">): StageScript => {
  let before = 0
  return {
    captions: steps.map(({ caption }) => caption),
    morph: steps.map(({ caption }, step) => {
      const word = step === 0 ? 0 : before + 1
      before += wordsIn(caption).length
      return { word, step }
    })
  }
}

/** When a code morph or a diagram gets to a step, for a learner who goes there by hand. */
export const momentOfStep = ({ cues }: StageTimeline, tag: "Morph" | "Diagram", step: number): number | undefined =>
  cues.find((cue) => cue._tag === tag && cue.step === step)?.atMs
