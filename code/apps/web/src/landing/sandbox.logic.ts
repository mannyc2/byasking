/**
 * The lesson anyone can try on the landing page, with no account: Socrates' question to the boy in Plato's Meno,
 * which side makes a square twice the size of one with sides of 2. Everything here is pure. It says what the learner
 * tried, how the tutor reads it, and what the stage and the record show after each answer. Nothing leaves the browser.
 */
import { Level, type Rating, rating } from "@tutor/domain"
import { Schema } from "effect"

/** A side the learner offered: a length, or the first square's diagonal. */
export const Try = Schema.TaggedUnion({
  Length: { side: Schema.Finite },
  Diagonal: {}
})
export type Try = typeof Try.Type

/** Why a typed answer wasn't taken as a side: no length in it, or one too long to draw beside the first square. */
export const Unread = Schema.Struct({ words: Schema.String, why: Schema.Literals(["no-side", "too-long"]) })
export type Unread = typeof Unread.Type

export const SandboxModel = Schema.Struct({
  /** Every side tried, in order. The lesson ends with the diagonal. */
  tries: Schema.Array(Try),
  /** What's in the answer bar. */
  typed: Schema.String,
  /** The last thing typed that the tutor couldn't take as a side. */
  unread: Schema.NullOr(Unread),
  /** How the tutor reads the last wrong try, by a reading's value. Empty once the learner has said it's not that. */
  reading: Schema.String,
  menuOpen: Schema.Boolean,
  whyOpen: Schema.Boolean
})
export type SandboxModel = typeof SandboxModel.Type

export const startingModel: SandboxModel = {
  tries: [],
  typed: "",
  unread: null,
  reading: "",
  menuOpen: false,
  whyOpen: false
}

/** The first square's side, and the area the new one needs. */
export const FIRST_SIDE = 2
export const TARGET_AREA = 8
/** The longest side the stage draws beside the first square. */
export const LONGEST_SIDE = 6

export type Beat = "ask" | "missed" | "found"

export const beatOf = ({ tries }: Pick<SandboxModel, "tries">): Beat => {
  const last = tries.at(-1)
  return last === undefined ? "ask" : last._tag === "Diagonal" ? "found" : "missed"
}

/** The wrong sides tried so far. */
export const misses = ({ tries }: Pick<SandboxModel, "tries">): ReadonlyArray<number> =>
  tries.flatMap((one) => (one._tag === "Length" ? [one.side] : []))

/** A number as the tutor says it: whole, or to two places with no trailing zeros. */
export const numberWords = (n: number): string => String(Math.round(n * 100) / 100)

export const areaOf = (side: number): number => side * side

/** "1 small square", "16 small squares": how the stage counts an area. */
export const smallSquares = (n: number): string => `${numberWords(n)} small ${n === 1 ? "square" : "squares"}`

const DIAGONAL = 2 * Math.SQRT2
const DIAGONAL_TRY: Try = { _tag: "Diagonal" }
const WORDS: Readonly<Record<string, number>> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 }

/** Words that name the diagonal, or the root that is its length. */
const namesDiagonal = (text: string) =>
  /diagonal|corner to corner|across the square|√|sqrt|root/.test(text) || /2\s*√\s*2|√\s*8/.test(text)

/** Words that say "twice the side" without a number. */
const namesDouble = (text: string) => /\b(double|twice|two times)\b/.test(text)

/** A side read from what was typed, or why none could be. A length close to the diagonal's is the diagonal. */
export const readAnswer = (typed: string): Try | Unread => {
  const text = typed.trim().toLowerCase()
  if (namesDiagonal(text)) return DIAGONAL_TRY
  const digits = /(\d+(?:[.,]\d+)?)/.exec(text)?.[1]
  const word = Object.keys(WORDS).find((name) => new RegExp(`\\b${name}\\b`).test(text))
  const side =
    digits !== undefined
      ? Number(digits.replace(",", "."))
      : namesDouble(text)
        ? 2 * FIRST_SIDE
        : word !== undefined
          ? WORDS[word]
          : undefined
  if (side === undefined || side <= 0) return { words: typed.trim(), why: "no-side" }
  if (Math.abs(side - DIAGONAL) < 0.01) return DIAGONAL_TRY
  return side > LONGEST_SIDE ? { words: typed.trim(), why: "too-long" } : { _tag: "Length", side }
}

export const isTry = (read: Try | Unread): read is Try => "_tag" in read

export const sameTry = (a: Try, b: Try): boolean =>
  a._tag === "Length" ? b._tag === "Length" && a.side === b.side : b._tag === "Diagonal"

/** The answers on the stage to press. Anything else can be typed. */
export const CHOICES = [
  { value: "4", label: "4" },
  { value: "3", label: "3" },
  { value: "the diagonal", label: "The diagonal" }
] as const

/** How the tutor can read a wrong side, for the stated guess and its Change. */
export const READINGS = [
  { value: "doubles", words: "doubling the side doubles the area" },
  { value: "between", words: "a side between 2 and 4 lands on 8" },
  { value: "longer", words: "any longer side will do" }
] as const

export type ReadingValue = (typeof READINGS)[number]["value"]

/** The reading the tutor states first: twice the side is the boy's own answer in the Meno. */
export const firstReading = (side: number): ReadingValue | "" =>
  side <= FIRST_SIDE ? "" : side === 2 * FIRST_SIDE ? "doubles" : side < 2 * FIRST_SIDE ? "between" : "longer"

/** The model after an answer: taken as a side, or kept in the bar with a reply saying why it wasn't. */
export const answered = (model: SandboxModel, read: Try | Unread): SandboxModel => {
  if (!isTry(read)) return { ...model, unread: read }
  const reading = read._tag === "Length" ? firstReading(read.side) : ""
  return { ...model, tries: [...model.tries, read], typed: "", unread: null, reading, menuOpen: false, whyOpen: false }
}

/** The skill this lesson checks, and the level it starts and ends at (the words come from `levelMeanings`). */
export const SKILL = "The double square"
export const LEVEL_BEFORE = Level.make(1)
export const LEVEL_AFTER = Level.make(2)

/**
 * The days to a new card's first review for each rating, as `fsrs6Schedule` in `@tutor/scheduler` gives them (ts-fsrs
 * 5.4.2's default weights, 0.9 retention, no fuzz, no short-term steps). Each is the first stability rounded, kept a
 * day past the rating below it: stabilities of 0.212, 1.2931, 2.3065 and 8.2956 days make 1, 2, 3 and 8.
 */
const FIRST_REVIEW_DAYS: Readonly<Record<Rating, number>> = { again: 1, hard: 2, good: 3, easy: 8 }

export const firstReviewDays = (rated: Rating): number => FIRST_REVIEW_DAYS[rated]

/** What the lesson would have recorded, once the diagonal is found: the rating the server gives, and the review. */
export interface Outcome {
  readonly prompted: boolean
  readonly rating: Rating
  readonly reviewDays: number
}

export const outcomeOf = (model: Pick<SandboxModel, "tries">): Outcome | undefined => {
  if (beatOf(model) !== "found") return undefined
  // A wrong side first means the tutor asked again, which is a prompt: the server rates that check "hard".
  const prompted = misses(model).length > 0
  const rated = rating({ outcome: "correct", prompted, confidence: null, targetLevel: LEVEL_AFTER }, LEVEL_BEFORE)
  return {
    prompted,
    rating: rated,
    reviewDays: firstReviewDays(rated)
  }
}

/** "in 1 day", "in 2 days". */
export const reviewWords = (days: number): string => `in ${days} ${days === 1 ? "day" : "days"}`
