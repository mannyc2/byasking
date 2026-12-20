/** When each word is said: worked out at reading pace, or taken from a voice that said it. */
import { motion } from "@tutor/design-system/tokens"
import { alignSequences } from "../morph/align.ts"
import type { WordTiming } from "./schema.ts"

/** The words as a cue counts them: runs of anything that isn't space. */
export const wordsIn = (caption: string): ReadonlyArray<string> => caption.match(/\S+/gu) ?? []

/** How long the voice rests after a word, in words. */
const rest = { sentence: 1.75, clause: 0.75, caption: 2.5 } as const
/** A word of this many letters takes exactly its share of the pace. */
const USUAL_LETTERS = 5
const CLOSING = /["'”’»)\]}]+$/u

const restAfter = (word: string, endsCaption: boolean): number => {
  if (endsCaption) return rest.caption
  const bare = word.replace(CLOSING, "")
  return /[.!?…]$/u.test(bare) ? rest.sentence : /[,;:—–]$/u.test(bare) ? rest.clause : 0
}

/** A long word takes longer to say, within reason. */
const shareOf = (word: string): number => Math.min(Math.max(0.5 + word.length / (2 * USUAL_LETTERS), 0.6), 1.8)

/** Every word of every caption in order, and the caption it's in. */
const numbered = (captions: ReadonlyArray<string>) =>
  captions.flatMap((caption, captionIndex) =>
    wordsIn(caption).map((word, i, words) => ({ word, captionIndex, last: i === words.length - 1 }))
  )

/**
 * When each word comes at a reading pace, with a rest where a reader would take one. The same captions always give the
 * same times, so text with no voice can drive the stage by itself.
 */
export const estimateWordTimings = (
  captions: ReadonlyArray<string>,
  wordsPerMinute: number = motion.readingWpm
): ReadonlyArray<WordTiming> => {
  const each = 60_000 / (wordsPerMinute > 0 ? wordsPerMinute : motion.readingWpm)
  let at = 0
  return numbered(captions).map(({ captionIndex, last, word }, wordIndex) => {
    const start = at
    const end = start + shareOf(word) * each
    at = end + restAfter(word, last) * each
    return { wordIndex, word, startMs: Math.round(start), endMs: Math.round(end), captionIndex }
  })
}

/** A word as a voice reports it. How it's spelt or split can differ from the caption. */
export interface SpokenWord {
  readonly word: string
  readonly startMs: number
  readonly endMs: number
}

const said = (word: string): string =>
  word
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "")

const durationOf = (timings: ReadonlyArray<{ readonly endMs: number }>): number =>
  timings.reduce((longest, { endMs }) => Math.max(longest, endMs), 0)

/**
 * Puts the captions' words on a voice's times. A word the voice said takes its time from it. One it reported some other
 * way ("2" as "two") shares the time between its neighbours, by how long it would take to say. Times never go back.
 */
export const alignAudioTimings = (
  captions: ReadonlyArray<string>,
  wordTimings: ReadonlyArray<SpokenWord>
): ReadonlyArray<WordTiming> => {
  const guess = estimateWordTimings(captions)
  if (wordTimings.length === 0) return guess
  const wanted = guess.map(({ word }) => said(word))
  const heard = wordTimings.map(({ word }) => said(word))
  const pairs = alignSequences(heard.length, wanted.length, {
    same: (from, to) => heard[from] !== "" && heard[from] === wanted[to],
    weight: (to) => 1 + Math.min(wanted[to]?.length ?? 0, 12)
  })

  const out: Array<WordTiming> = []
  let from = wordTimings[0]?.startMs ?? 0
  let pending: Array<WordTiming> = []
  const place = (timing: WordTiming, startMs: number, endMs: number) => {
    const start = Math.max(Math.round(startMs), out.at(-1)?.startMs ?? 0)
    out.push({ ...timing, startMs: start, endMs: Math.max(Math.round(endMs), start) })
  }
  /** Spreads the words waiting for a time over what's left before `until`. */
  const spread = (until: number) => {
    const first = pending[0]?.startMs ?? 0
    const scale = Math.max(until - from, 0) / Math.max(durationOf(pending) - first, 1)
    for (const timing of pending) {
      place(timing, from + (timing.startMs - first) * scale, from + (timing.endMs - first) * scale)
    }
    pending = []
  }
  guess.forEach((timing, i) => {
    const heardAs = wordTimings[pairs.get(i) ?? -1]
    if (heardAs === undefined) {
      pending.push(timing)
      return
    }
    spread(heardAs.startMs)
    place(timing, heardAs.startMs, heardAs.endMs)
    from = heardAs.endMs
  })
  spread(durationOf(wordTimings))
  return out
}

/** The same words over another length of time, for a voice that gives its length and not its words. */
export const fitTimings = (timings: ReadonlyArray<WordTiming>, durationMs: number): ReadonlyArray<WordTiming> => {
  const scale = durationMs / Math.max(durationOf(timings), 1)
  return timings.map((timing) => ({
    ...timing,
    startMs: Math.round(timing.startMs * scale),
    endMs: Math.round(timing.endMs * scale)
  }))
}

export const lengthOf = durationOf
