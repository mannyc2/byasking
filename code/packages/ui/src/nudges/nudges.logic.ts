/**
 * Settings, under Notifications: a reminder on days when reviews are due, at a time the learner picks. The code and the
 * server call it a nudge. A learner never sees that word.
 */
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
  /** How it's sent, where there's more than one way. Left out, it's an email and there's nothing to pick. */
  readonly channel?: { readonly value: NudgeChannel; readonly onPick: (channel: NudgeChannel) => M } | undefined
  readonly onToggle: (enabled: boolean) => M
  readonly onTime: (at: string) => M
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
  label: `${o.channel === undefined ? "Email" : "Remind"} me when reviews are due`,
  detail: "At most one a day.",
  checked: o.enabled,
  onToggle: o.onToggle
})

/** The ways to be reminded, while reminders are on and there's more than one. */
export const nudgeChannels = <M>({
  channel,
  enabled,
  key
}: NudgesOptions<M>): ChoiceGroupOptions<M, NudgeChannel> | undefined =>
  enabled && channel !== undefined
    ? {
        key: `${key}:channel`,
        label: "How",
        layout: "grid",
        value: channel.value,
        choices: [
          { value: "email", icon: "mail", label: "Email", detail: "To the address you sign in with" },
          { value: "push", icon: "bell", label: "Notification", detail: "On your iPhone, from the app" }
        ],
        onPick: channel.onPick
      }
    : undefined

const timeLabel = "Time"

/** The web's own time field, which only ever holds a whole time or nothing. */
export const nudgeTime = <M>(o: NudgesOptions<M>): TimeFieldOptions<M> => ({
  key: `${o.key}:time`,
  label: timeLabel,
  value: normalizeClock(o.at) ?? null,
  onCommit: (at) => o.onTime(at ?? "")
})

/** A typed time, where there's no time field: checked as it's typed. */
export const nudgeTypedTime = <M>(o: NudgesOptions<M>): TextFieldOptions<M> => ({
  key: `${o.key}:time`,
  label: timeLabel,
  hint: `Hours and minutes, as ${clockExample}.`,
  value: o.at,
  error: clockProblem(o.at),
  onUpdate: o.onTime
})
