/**
 * A value against a range: a level from 0 to 5, or how much of a course is
 * done. The words say what the value means; the bar only lets the learner
 * compare at a glance, so it's ink and never a signal hue.
 */
export interface MeterOptions {
  /** What is measured: "Recollection". Screen readers hear it; nothing draws it. */
  readonly label: string
  /** From 0 to `max`. */
  readonly value: number
  readonly max: number
  /** What the value means: "Explains it unaided", "6 of 12 skills". */
  readonly words: string
  /** One segment per whole step, for levels. Otherwise one bar. */
  readonly steps?: boolean
  /** `inline` ends a row, `full` fills its width, `glyph` is 16 px, for a map. */
  readonly size?: "inline" | "full" | "glyph"
  /** The step to reach, shown as a notch above it. Only with `steps`. */
  readonly target?: number
  /** Leaves the words to screen readers. A glyph always does. */
  readonly hideWords?: boolean
}

/** The steps of a meter, in order: whether each is filled, and whether it's the one to reach. */
export const meterSteps = (o: MeterOptions): ReadonlyArray<{ readonly filled: boolean; readonly target: boolean }> =>
  Array.from({ length: o.max }, (_, i) => ({ filled: i < o.value, target: i + 1 === o.target }))

/** How full a meter is, from 0 to 100. */
export const meterPercent = (o: MeterOptions): number =>
  o.max <= 0 ? 0 : Math.min(100, Math.max(0, (o.value / o.max) * 100))
