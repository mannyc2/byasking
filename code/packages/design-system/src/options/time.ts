/**
 * Dates and times in words. Every function takes the learner's own `now`,
 * so the same moment always reads the same way and nothing here asks for
 * the clock. The zone that `now` is in is the zone the words are in.
 */
import { DateTime } from "effect"
import type { TextOptions } from "./text.ts"

/**
 * - `relative`: how far off: "in 3 days", "2 hours ago".
 * - `day`: the day as people say it: "Today", "Friday", then "12 January".
 * - `date`: "12 January", with the year when it isn't this one.
 * - `clock`: "14:05".
 */
export type TimeForm = "relative" | "day" | "date" | "clock"

export interface TimeOptions extends TextOptions {
  readonly at: DateTime.DateTime
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  readonly form?: TimeForm
}

const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const months = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December"
]

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const twoDigits = (n: number) => String(n).padStart(2, "0")

/** Midnights apart, counted on the calendar, so a day with a clock change still counts as one. */
const daysApart = (at: DateTime.Zoned, now: DateTime.Zoned): number => {
  const date = (t: DateTime.Zoned) => {
    const { day, month, year } = DateTime.toParts(t)
    return Date.UTC(year, month - 1, day)
  }
  return Math.round((date(at) - date(now)) / DAY)
}

const clock = (at: DateTime.Zoned) => {
  const { hour, minute } = DateTime.toParts(at)
  return `${twoDigits(hour)}:${twoDigits(minute)}`
}

const date = (at: DateTime.Zoned, now: DateTime.Zoned) => {
  const { day, month, year } = DateTime.toParts(at)
  const sameYear = year === DateTime.toParts(now).year
  return `${day} ${months[month - 1]}${sameYear ? "" : ` ${year}`}`
}

const weekday = (at: DateTime.Zoned) => weekdays[DateTime.toParts(at).weekDay]

const day = (at: DateTime.Zoned, now: DateTime.Zoned) => {
  const days = daysApart(at, now)
  if (days === 0) return "Today"
  if (days === 1) return "Tomorrow"
  if (days === -1) return "Yesterday"
  // Within the week ahead a weekday can only mean one day.
  return days > 1 && days < 7 ? weekday(at) : date(at, now)
}

const away = (count: number, unit: string) => {
  const n = Math.abs(count)
  const words = `${n} ${unit}${n === 1 ? "" : "s"}`
  return count > 0 ? `in ${words}` : `${words} ago`
}

const relative = (at: DateTime.Zoned, now: DateTime.Zoned) => {
  const ms = DateTime.toEpochMillis(at) - DateTime.toEpochMillis(now)
  const minutes = Math.round(ms / MINUTE)
  const hours = Math.round(ms / HOUR)
  const days = daysApart(at, now)
  if (minutes === 0) return "now"
  if (Math.abs(minutes) < 60) return away(minutes, "minute")
  if (days === 0 || Math.abs(hours) < 12) return away(hours, "hour")
  if (days === 1) return "tomorrow"
  if (days === -1) return "yesterday"
  if (Math.abs(days) < 14) return away(days, "day")
  if (Math.abs(days) < 60) return away(Math.round(days / 7), "week")
  if (Math.abs(days) < 365) return away(Math.round(days / 30.4), "month")
  return away(Math.round(days / 365.25), "year")
}

const inWords = { relative, day, date, clock } satisfies Record<
  TimeForm,
  (at: DateTime.Zoned, now: DateTime.Zoned) => string | undefined
>

/** The words a moment is shown as. */
export const timeWords = ({ at, form = "relative", now }: TimeOptions): string =>
  inWords[form](DateTime.setZone(at, now.zone), now) ?? ""

/** The day the learner is in, without the year: "Friday 22 December". */
export const todayWords = (now: DateTime.Zoned): string => {
  const { day: dayOfMonth, month } = DateTime.toParts(now)
  return `${weekday(now)} ${dayOfMonth} ${months[month - 1]}`
}

/** How many days off it is on the learner's calendar: 0 for today, -1 for yesterday. */
export const daysAway = ({ at, now }: Pick<TimeOptions, "at" | "now">): number =>
  daysApart(DateTime.setZone(at, now.zone), now)

/** Whether the words leave the moment open, so a screen reader should hear it in full after them. */
export const isLoose = ({ form = "relative" }: TimeOptions): boolean => form === "relative" || form === "day"

/** The moment in full, for screen readers and on hover: "Friday 22 December 2026 at 14:05". */
export const exactTime = ({ at, now }: TimeOptions): string => {
  const here = DateTime.setZone(at, now.zone)
  const { day: dayOfMonth, month, year } = DateTime.toParts(here)
  return `${weekday(here)} ${dayOfMonth} ${months[month - 1]} ${year} at ${clock(here)}`
}
