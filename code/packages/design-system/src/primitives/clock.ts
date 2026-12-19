/**
 * The text clock. The tutor's words arrive at reading pace and the stage's
 * steps fire on trigger words, so the rail and the stage need the same
 * notion of "how far along". These are the pure parts, plus `Word`.
 */
import type { Html } from "effect/ui/html"
import { motion } from "../tokens.ts"

export type WordState = "said" | "current" | "waiting"

/** How many words are revealed `ms` after a beat starts, at `wpm`. */
export const revealedAt = (ms: number, wpm: number = motion.readingWpm): number =>
  Math.max(0, Math.floor((ms / 60000) * wpm))

/** The state of word `index` when `revealed` words are out. */
export const wordState = (index: number, revealed: number): WordState =>
  index < revealed - 1 ? "said" : index === revealed - 1 ? "current" : "waiting"

/** One word on the clock. Waiting words are drawn faint and hidden from screen readers. */
export const Word = <M>(h: Html.H<M>, state: WordState) =>
  h.span
    .class("p-word")
    .attr("data-state", state)
    .attr("aria-hidden", state === "waiting" ? "true" : undefined)
