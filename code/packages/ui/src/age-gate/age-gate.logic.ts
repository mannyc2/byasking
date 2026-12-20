/**
 * Asks for the learner's own date of birth before an account is made. The learner types it: the field
 * starts empty, and nothing fills it in, neither the page nor a picker's default day.
 */
import type { PressableOptions } from "@tutor/design-system/options"
import { DateTime } from "effect"

/** A day on the calendar, with no time and no zone. `month` counts from 1. */
export interface CalendarDate {
  readonly year: number
  readonly month: number
  readonly day: number
}

export type AgeGateState =
  /** `problem` says what's wrong with what was typed, once Continue was pressed. */
  | { readonly _tag: "Asking"; readonly problem?: string | undefined }
  | { readonly _tag: "Passed" }
  | { readonly _tag: "Blocked" }

export interface AgeGateOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly state: AgeGateState
  /** What's typed so far, as "2009-04-17" once whole. It starts empty. */
  readonly value: string
  /** The youngest age allowed: see `minimumAges`. */
  readonly minAge: number
  readonly onType: (value: string) => M
  readonly onContinue: M
}

/**
 * The youngest age that may hold an account, by where the learner is. 13 under COPPA in the US and under
 * UK GDPR; 16 in the EU, which is GDPR's own age unless a member state sets a lower one.
 */
export const minimumAges = { us: 13, uk: 13, eu: 16, other: 13 } as const

export const isLeapYear = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0

export const daysInMonth = (year: number, month: number): number => {
  if (month === 2) return isLeapYear(year) ? 29 : 28
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31
}

/** A whole date, with any one or two marks between its parts: "2009-04-17", "2009/4/17", "2009 04 17". */
export const parseBirthDate = (typed: string): CalendarDate | undefined => {
  const parts = /^\s*(\d{4})\D{1,2}(\d{1,2})\D{1,2}(\d{1,2})\s*$/.exec(typed)
  if (parts === null) return undefined
  const [year, month, day] = [Number(parts[1]), Number(parts[2]), Number(parts[3])]
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month) ? { year, month, day } : undefined
}

/** The learner's own day: the calendar where they are, not UTC's. */
export const todayOf = (now: DateTime.Zoned): CalendarDate => {
  const { day, month, year } = DateTime.toParts(now)
  return { year, month, day }
}

const order = (a: CalendarDate, b: CalendarDate): number => a.year - b.year || a.month - b.month || a.day - b.day

/**
 * Whole years from `birth` to `on`, counted on the calendar. A birthday is reached on its own day, so someone
 * is 13 on their 13th birthday and not the day before. Someone born on 29 February turns a year older on
 * 1 March in other years, the later of the two days a law could mean.
 */
export const ageOn = (birth: CalendarDate, on: CalendarDate): number => {
  const before = on.month < birth.month || (on.month === birth.month && on.day < birth.day)
  return on.year - birth.year - (before ? 1 : 0)
}

export type AgeCheck =
  | { readonly _tag: "Invalid"; readonly problem: string }
  | { readonly _tag: "Passed" }
  | { readonly _tag: "Blocked" }

export const dateExample = "2009-04-17"

/** What the page does with Continue. It keeps a Blocked answer, so typing another date can't get round it. */
export const checkAge = ({
  minAge,
  now,
  value
}: {
  readonly value: string
  readonly now: DateTime.Zoned
  readonly minAge: number
}): AgeCheck => {
  if (value.trim() === "") return { _tag: "Invalid", problem: "Type your date of birth to go on." }
  const birth = parseBirthDate(value)
  if (birth === undefined) {
    return { _tag: "Invalid", problem: `That isn't a date. Type the year, month and day, as ${dateExample}.` }
  }
  const today = todayOf(now)
  if (order(birth, today) > 0) return { _tag: "Invalid", problem: "That day hasn't come yet. Check the year." }
  const age = ageOn(birth, today)
  if (age > 120) return { _tag: "Invalid", problem: "Check the year." }
  return age >= minAge ? { _tag: "Passed" } : { _tag: "Blocked" }
}

/** What the web's date field holds: midnight UTC on the day typed, or nothing. */
export const fieldDate = (value: string): DateTime.Utc | null => {
  const date = parseBirthDate(value)
  return date === undefined ? null : DateTime.makeUnsafe({ year: date.year, month: date.month, day: date.day })
}

/** The web's date field commits midnight UTC on the day picked, so its UTC date is that day: "2009-04-17". */
export const fromFieldDate = (date: DateTime.Utc | null): string =>
  date === null ? "" : DateTime.formatIsoDateUtc(date)

export const ageGateWords = ({
  minAge,
  state
}: Pick<AgeGateOptions<unknown>, "minAge" | "state">): { readonly title: string; readonly body: string } => {
  switch (state._tag) {
    case "Asking":
      return {
        title: "When were you born?",
        body: `You need to be ${minAge} or older to have an account.`
      }
    case "Passed":
      return { title: "Thanks", body: "You can go on and make your account." }
    case "Blocked":
      return {
        title: "You can't make an account yet",
        body: `You need to be ${minAge} or older to use the tutor.`
      }
  }
}

export const birthDateHint = `Year, month and day, as ${dateExample}`

export const continueButton = <M>(o: AgeGateOptions<M>): PressableOptions<M> => ({
  label: "Continue",
  emphasis: "primary",
  disabled: o.value.trim() === "",
  onPress: o.onContinue
})
