/** Settings: a reminder on days when reviews are due, at a time and by a way the learner picks. */
import type {
  ChoiceGroupOptions,
  SwitchOptions,
  TextFieldOptions,
  TimeFieldOptions
} from "@tutor/design-system/options"

export type NudgeChannel = "email" | "push"

export interface NudgesOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly enabled: boolean
  /** The time of day as "08:30", or what's typed so far on a surface with no time field. */
  readonly at: string
  readonly channel: NudgeChannel
  readonly onToggle: (enabled: boolean) => M
  readonly onTime: (at: string) => M
  readonly onChannel: (channel: NudgeChannel) => M
}

/** "8:30", "08:30" and "0830" are all half past eight. Anything else isn't a time. */
export const normalizeClock = (typed: string): string | undefined => {
  const parts = /^\s*(\d{1,2}):?(\d{2})\s*$/.exec(typed)
  if (parts === null) return undefined
  const [hour, minute] = [Number(parts[1]), Number(parts[2])]
  return hour < 24 && minute < 60 ? `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}` : undefined
}

export const clockExample = "08:30"

export const clockProblem = (typed: string): string | undefined => {
  if (typed.trim() === "") return `Type a time, such as ${clockExample}.`
  return normalizeClock(typed) === undefined
    ? `Type hours from 0 to 23 and minutes, such as ${clockExample}.`
    : undefined
}

export const nudgeSwitch = <M>(o: NudgesOptions<M>): SwitchOptions<M> => ({
  label: "Remind me about reviews",
  detail: "One message on a day when reviews are due, and none on other days.",
  checked: o.enabled,
  onToggle: o.onToggle
})

export const nudgeChannels = <M>(o: NudgesOptions<M>): ChoiceGroupOptions<M, NudgeChannel> => ({
  key: `${o.key}:channel`,
  label: "How",
  value: o.channel,
  choices: [
    { value: "email", label: "Email" },
    { value: "push", label: "Notification", detail: "On your iPhone, from the app" }
  ],
  onPick: o.onChannel
})

const timeLabel = "When"
const timeHint = "In your own time zone."

/** The web's own time field, which only ever holds a whole time or nothing. */
export const nudgeTime = <M>(o: NudgesOptions<M>): TimeFieldOptions<M> => ({
  key: `${o.key}:time`,
  label: timeLabel,
  hint: timeHint,
  value: normalizeClock(o.at) ?? null,
  onCommit: (at) => o.onTime(at ?? "")
})

/** A typed time, where there's no time field: checked as it's typed. */
export const nudgeTypedTime = <M>(o: NudgesOptions<M>): TextFieldOptions<M> => ({
  key: `${o.key}:time`,
  label: timeLabel,
  hint: `${timeHint} Hours and minutes, as ${clockExample}.`,
  value: o.at,
  error: clockProblem(o.at),
  onUpdate: o.onTime
})
