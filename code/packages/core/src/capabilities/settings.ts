import { Context, type Effect, Layer, Schema } from "effect"
import { defineContract, modelText, NoInput } from "@tutor/capability"
import { Name, type TextRejected } from "@tutor/domain"
import { Declared } from "../declared.ts"

export const ThemeChoice = Schema.Literals(["light", "dark", "system"])
export const MotionChoice = Schema.Literals(["device", "reduce", "full"])

/** How the tutor's pages look and move. `pace` is words a minute; null keeps the design's usual pace. */
export const Appearance = Schema.Struct({
  theme: ThemeChoice,
  motion: MotionChoice,
  pace: Schema.NullOr(Schema.Int.check(Schema.isBetween({ minimum: 150, maximum: 400 })))
})
export type Appearance = typeof Appearance.Type

export const defaultAppearance: Appearance = { theme: "light", motion: "device", pace: null }

/** A time of day, 24-hour, as "08:30". */
export const NudgeTime = Schema.String.check(Schema.isPattern(/^(?:[01]\d|2[0-3]):[0-5]\d$/u)).annotate({
  description: "A time of day on a 24-hour clock, such as 08:30"
})

export const DEFAULT_NUDGE_TIME = "08:30"

/** Everything the learner set about themselves, kept in their own store. */
export const LearnerPreferences = Schema.Struct({
  /** What the tutor calls them. Null until they say. */
  name: Schema.NullOr(Name),
  /** An IANA time zone. It decides what "today" is for reviews and levels. */
  timeZone: Schema.String,
  /** Review reminders by email, on days reviews are due. Off until the learner turns them on. */
  nudgesEnabled: Schema.Boolean,
  /** When in their day a reminder goes out. */
  nudgeTime: NudgeTime,
  appearance: Appearance
})
export type LearnerPreferences = typeof LearnerPreferences.Type

/** Only what the learner changed. */
export const UpdateSettings = Schema.Struct({
  /** Null takes the name away. Left out, it stays: an `undefined` would go over the wire as null, so none is taken. */
  name: Schema.optionalKey(Schema.NullOr(Name)),
  timeZone: Schema.optional(Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(64))),
  nudgesEnabled: Schema.optional(Schema.Boolean),
  nudgeTime: Schema.optional(NudgeTime),
  appearance: Schema.optional(
    Schema.Struct({
      theme: Schema.optional(ThemeChoice),
      motion: Schema.optional(MotionChoice),
      pace: Schema.optional(Appearance.fields.pace)
    })
  )
})
export type UpdateSettings = typeof UpdateSettings.Type

/**
 * The learner's settings, where their data is: reading them costs no other database. A time zone that isn't one is
 * refused rather than stored, since every local day is counted in it.
 */
export class SettingsStore extends Context.Service<
  SettingsStore,
  {
    readonly get: Effect.Effect<LearnerPreferences>
    readonly update: (patch: UpdateSettings) => Effect.Effect<LearnerPreferences, TextRejected>
  }
>()("@tutor/core/capabilities/settings/SettingsStore") {}

/** What the learner changed, laid over what they had. */
export const patchPreferences = (current: LearnerPreferences, patch: UpdateSettings): LearnerPreferences => {
  const { motion, pace, theme } = patch.appearance ?? {}
  return {
    name: patch.name === undefined ? current.name : patch.name,
    timeZone: patch.timeZone ?? current.timeZone,
    nudgesEnabled: patch.nudgesEnabled ?? current.nudgesEnabled,
    nudgeTime: patch.nudgeTime ?? current.nudgeTime,
    appearance: {
      theme: theme ?? current.appearance.theme,
      motion: motion ?? current.appearance.motion,
      pace: pace === undefined ? current.appearance.pace : pace
    }
  }
}

const describe = ({ name, nudgeTime, nudgesEnabled, timeZone }: LearnerPreferences) =>
  `${name === null ? "" : `They go by ${name}. `}Time zone ${timeZone}. ` +
  `Review reminders ${nudgesEnabled ? `on, at ${nudgeTime}` : "off"}.`

export const getSettings = defineContract("get_settings", {
  description:
    "The learner's settings: what to call them, their time zone, which decides what today is for reviews and levels, whether review " +
    "reminders go out and when, and how the tutor's pages look.",
  scope: "tutor:read",
  input: NoInput,
  output: LearnerPreferences,
  errors: [],
  annotations: { title: "Get settings", readOnly: true, idempotent: true },
  dependencies: [SettingsStore],
  http: { method: "GET", path: "/api/settings" },
  mcp: { exposed: true, toModelOutput: (settings) => modelText(describe(settings)) }
})

/** For the learner's own pages, so it is no MCP tool. */
export const updateSettings = defineContract("update_settings", {
  description:
    "Change the learner's settings. Send only what changes. A time zone is an IANA name such as Europe/Paris.",
  scope: "tutor:manage",
  input: UpdateSettings,
  output: LearnerPreferences,
  errors: [Declared.TextRejected],
  annotations: { title: "Change settings", readOnly: false, destructive: false, idempotent: true },
  dependencies: [SettingsStore],
  http: { method: "PATCH", path: "/api/settings" }
})

export const Settings = Layer.mergeAll(
  getSettings.layer(() => SettingsStore.use((store) => store.get)),
  updateSettings.layer((patch) => SettingsStore.use((store) => store.update(patch)))
)
