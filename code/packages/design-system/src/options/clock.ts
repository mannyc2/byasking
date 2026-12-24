/**
 * The text clock. The tutor's words arrive at reading pace and the stage's
 * steps fire on trigger words, so the words and the stage need the same
 * notion of "how far along".
 */
export type WordState = "said" | "current" | "waiting"

/** The state of word `index` when `revealed` words are out. */
export const wordState = (index: number, revealed: number): WordState =>
  index < revealed - 1 ? "said" : index === revealed - 1 ? "current" : "waiting"
