/** How likely a skill is to be recalled over time, and when it's next reviewed. */
import { type LinePlotOptions, type PlotLabel, type PlotMark, timeWords } from "@tutor/design-system/options"
import { DateTime } from "effect"

/** A point on the curve: days from now (negative is past) and the chance of recall, from 0 to 1. */
export interface RecallPoint {
  readonly day: number
  readonly recall: number
}

export type RetentionState =
  /** Nothing reviewed yet, so there's no curve to draw. */
  | { readonly _tag: "Empty" }
  | {
      readonly _tag: "Ready"
      /** In order of day, from the scheduler. About 40 look smooth across a phone. */
      readonly points: ReadonlyArray<RecallPoint>
      /** `null` when none is planned. */
      readonly next: DateTime.DateTime | null
    }

export interface RetentionCurveOptions {
  /** The skill: "Recollection". */
  readonly skill: string
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  /** `spark` is a small line beside a skill's name, with its words for screen readers only. */
  readonly size?: "full" | "spark"
  /** The chance of recall the reviews keep it above. 0.9 when not given. */
  readonly target?: number
  readonly state: RetentionState
}

const DAY = 24 * 60 * 60 * 1000
const TARGET = 0.9

/** The chance of recall on a day, read off the curve between its points. Past either end, the end's own. */
export const recallAt = (points: ReadonlyArray<RecallPoint>, day: number): number => {
  const after = points.findIndex((point) => point.day >= day)
  if (after === -1) return points.at(-1)?.recall ?? 0
  const b = points[after]
  const a = points[after - 1]
  if (b === undefined) return 0
  if (a === undefined || b.day === a.day) return b.recall
  return a.recall + ((b.recall - a.recall) * (day - a.day)) / (b.day - a.day)
}

/** Days from now to a moment, as the curve counts them. */
const daysFrom = (now: DateTime.Zoned, at: DateTime.DateTime): number =>
  (DateTime.toEpochMillis(at) - DateTime.toEpochMillis(now)) / DAY

/** A chance in words, since a percentage reads like a grade. */
const recallWords = (recall: number): string => {
  if (recall >= 0.9) return "You'll very likely recall this today."
  if (recall >= 0.75) return "You'll probably recall this today."
  if (recall >= 0.5) return "You may or may not recall this today."
  return "You'd probably not recall this today."
}

const nextReviewWords = (next: DateTime.DateTime | null, now: DateTime.Zoned): string => {
  if (next === null) return "No review is planned."
  return daysFrom(now, next) <= 0
    ? "It's due for review now."
    : `The next review is ${timeWords({ at: next, now, form: "day" }).replace(/^(Today|Tomorrow)$/, (day) => day.toLowerCase())}.`
}

export const RETENTION_EMPTY = "There's no curve yet. It starts after the first review."
/** Where a spark would be, beside a skill's name. */
export const RETENTION_SPARK_EMPTY = "No reviews yet"

/** The sentence over the chart, which is also what screen readers hear in its place. */
export const retentionSummary = ({ now, state }: Pick<RetentionCurveOptions, "now" | "state">): string =>
  state._tag === "Empty"
    ? RETENTION_EMPTY
    : `${recallWords(recallAt(state.points, 0))} ${nextReviewWords(state.next, now)}`

const percent = (chance: number) => `${Math.round(chance * 100)} percent`

/** The numbers behind the words, for screen readers. */
export const retentionNumbers = (o: RetentionCurveOptions): string => {
  if (o.state._tag === "Empty") return RETENTION_EMPTY
  const { next, points } = o.state
  const target = `The reviews keep it above ${percent(o.target ?? TARGET)}.`
  const now = `The chance of recall now is about ${percent(recallAt(points, 0))}.`
  // Once the review has come, there's no "by then" to speak of.
  return next === null || daysFrom(o.now, next) <= 0
    ? `${now} ${target}`
    : `${now} By the next review it's about ${percent(recallAt(points, daysFrom(o.now, next)))}. ${target}`
}

const SPARK = 40

/** The chart. `undefined` with nothing to draw. */
export const retentionPlot = (o: RetentionCurveOptions): LinePlotOptions | undefined => {
  if (o.state._tag === "Empty" || o.state.points.length === 0) return undefined
  const { next, points } = o.state
  const full = o.size !== "spark"
  const target = o.target ?? TARGET
  const nextDay = next === null ? undefined : daysFrom(o.now, next)
  const from = Math.min(0, points[0]?.day ?? 0)
  const to = Math.max(0, points.at(-1)?.day ?? 0, nextDay ?? 0)
  const inside = nextDay !== undefined && nextDay > 0 && nextDay <= to
  const marks: ReadonlyArray<PlotMark> = [
    { x: 0, y: recallAt(points, 0), form: "dot" },
    ...(inside ? [{ x: nextDay, y: recallAt(points, nextDay), form: "ring" as const }] : [])
  ]
  const ticks: ReadonlyArray<PlotLabel> =
    inside && next !== null ? [{ at: nextDay, label: timeWords({ at: next, now: o.now, form: "day" }) }] : []
  return {
    label: retentionSummary(o),
    x: { from, to: to === from ? from + 1 : to },
    y: { from: 0, to: 1 },
    points: points.map(({ day, recall }) => ({ x: day, y: recall })),
    marks,
    ...(full ? { target: { at: target, label: `${Math.round(target * 100)}%` }, now: { at: 0, label: "Now" } } : {}),
    ...(full && ticks.length > 0 ? { ticks } : {}),
    ...(full ? {} : { height: SPARK })
  }
}
