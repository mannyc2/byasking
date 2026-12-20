/**
 * What the tutor says in the landing page's lesson: the caption under the drawing at each beat, the reading it states
 * after a wrong side, and why it reads it that way. Words that name something on the drawing carry the same signal as
 * that thing (decision 2), and the one question is the only thing asked (decision 12).
 */
import type { Signal } from "@tutor/design-system/options"
import type { CaptionOptions, Phrase, WhyEvidence } from "@tutor/ui/logic"
import {
  areaOf,
  beatOf,
  FIRST_SIDE,
  LONGEST_SIDE,
  misses,
  numberWords,
  outcomeOf,
  type SandboxModel,
  smallSquares,
  TARGET_AREA
} from "./sandbox.logic.ts"

const FIRST: Signal = { link: "link1" }
const WANTED: Signal = { state: "attention" }

const said = (text: string, signal: Signal): Phrase => ({ text, signal })

/** The opening question, which the lesson keeps asking until the diagonal is found. */
export const QUESTION = "What side would give a square twice as big?"

const ASK: ReadonlyArray<Phrase> = [
  "Here is a square with sides of ",
  said(String(FIRST_SIDE), FIRST),
  ", so it holds ",
  said(smallSquares(areaOf(FIRST_SIDE)), FIRST),
  ". What side would give a square twice as big, holding ",
  said(String(TARGET_AREA), WANTED),
  "?"
]

/**
 * What the count of a wrong side shows. Nothing is struck on a first miss (decision 15): the count is said in plain
 * words, since a conflict mark in a caption is drawn as a strike. The figure carries the conflict hue on its fill.
 */
const counted = (side: number): ReadonlyArray<Phrase> => {
  const area = areaOf(side)
  const made: ReadonlyArray<Phrase> = ["A side of ", said(numberWords(side), { state: "own" }), " makes "]
  if (area <= areaOf(FIRST_SIDE)) return [...made, smallSquares(area), ", no bigger than ours. "]
  const short = area < TARGET_AREA
  return [...made, smallSquares(area), short ? ", still short of " : ", not ", said(String(TARGET_AREA), WANTED), ". "]
}

/** The tutor's next sentence follows the reading the learner keeps, so Change changes what it says. */
const nudge = (reading: string, side: number): string => {
  switch (reading) {
    case "doubles":
      return "Doubling the side doubles the width and the height, so the area grows four times. "
    case "between":
      return areaOf(side) > TARGET_AREA
        ? `Between 2 and 4 is right, and ${numberWords(side)} still overshoots. `
        : `Between 2 and 4 is right, and ${numberWords(side)} still falls short. `
    case "longer":
      return "A longer side does make it bigger, so the question is how much longer. "
    default:
      return ""
  }
}

const asked = (missed: number): string =>
  missed < 2
    ? "What side gives exactly 8?"
    : "Is there a line already drawn in the first square that could be its side?"

const unreadReply = ({ unread }: Pick<SandboxModel, "unread">): ReadonlyArray<Phrase> => {
  if (unread === null) return []
  return unread.why === "no-side"
    ? [
        "I couldn't find a side in ",
        said(`“${unread.words}”`, { state: "own" }),
        ". Try a number, or a line you can see. "
      ]
    : [
        "A side of ",
        said(`“${unread.words}”`, { state: "own" }),
        ` makes a square far past 8, too big to draw here. Try one under ${LONGEST_SIDE}. `
      ]
}

const FOUND: ReadonlyArray<Phrase> = [
  "The ",
  said("diagonal", FIRST),
  " cuts the first square into two halves. The tilted square drawn on it holds four of those halves, which make ",
  said(smallSquares(TARGET_AREA), { state: "agree" }),
  ", twice the first. "
]

/** The caption under the drawing, for the beat the lesson is at. */
export const captionOf = (model: SandboxModel): CaptionOptions => {
  const missed = misses(model)
  switch (beatOf(model)) {
    case "ask":
      return { says: [...unreadReply(model), ...ASK], voice: "ask" }
    case "missed": {
      const side = missed.at(-1) ?? FIRST_SIDE
      const reply = model.unread === null ? [...counted(side), nudge(model.reading, side)] : unreadReply(model)
      return { says: [...reply, asked(missed.length)], voice: "ask" }
    }
    case "found":
      return {
        says: [
          ...FOUND,
          outcomeOf(model)?.prompted === true
            ? "You got there the way the boy in the Meno does: by being asked again."
            : "First try. The boy in the Meno needs a few."
        ]
      }
  }
}

/** How the tutor's stated reading starts after a wrong side. Change offers the READINGS. */
export const GUESS_LEAD = "I read that as"

/** The boy's own answer in Jowett's Meno, from the course's text, and Socrates on it. */
const BOY_82E: ReadonlyArray<WhyEvidence> = [
  { quote: "Clearly, Socrates, it will be double.", from: "Meno 82e" },
  { quote: "He only guesses that because the square is double, the line is double.", from: "Meno 82e" }
]

/** Why the tutor reads a wrong side the way it does: one sentence, and what it went on. */
export const whyOf = (side: number, reading: string): { claim: string; evidence: ReadonlyArray<WhyEvidence> } => {
  const answer = { quote: numberWords(side), from: "Your answer just now" }
  switch (reading) {
    case "doubles":
      return {
        claim: `You answered ${numberWords(side)} for a square with sides of 2, so I took it you doubled the side to double the area.`,
        evidence: [answer, ...BOY_82E]
      }
    case "between":
      return {
        claim: `You answered ${numberWords(side)}, between 2 and 4, so I took it you were aiming between a square too small and one too big.`,
        evidence: [answer]
      }
    default:
      return {
        claim: `You answered ${numberWords(side)}, longer than 2, so I took it that a longer side was the point.`,
        evidence: [answer]
      }
  }
}
