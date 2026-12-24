/** When each word is said, worked out at reading pace. */
import { motion } from "@tutor/design-system/tokens"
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

/** When the last of them ends. */
export const lengthOf = (timings: ReadonlyArray<{ readonly endMs: number }>): number =>
  timings.reduce((longest, { endMs }) => Math.max(longest, endMs), 0)
