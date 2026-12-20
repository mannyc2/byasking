import { Context, type Effect, Layer, Schema } from "effect"
import { defineContract, modelText, NoInput } from "@tutor/capability"
import type { TextRejected } from "@tutor/domain"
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

/** The patch's appearance laid over the current one. */
export const mergeAppearance = (current: Appearance, patch: UpdateSettings["appearance"]): Appearance => ({
  theme: patch?.theme ?? current.theme,
  motion: patch?.motion ?? current.motion,
  pace: patch?.pace === undefined ? current.pace : patch.pace
})

const describe = ({ nudgeTime, nudgesEnabled, timeZone }: LearnerPreferences) =>
  `Time zone ${timeZone}. Review reminders ${nudgesEnabled ? `on, at ${nudgeTime}` : "off"}.`

export const getSettings = defineContract("get_settings", {
  description:
    "The learner's settings: their time zone, which decides what today is for reviews and levels, whether review " +
    "reminders go out and when, and how the tutor's pages look.",
  scope: "tutor:read",
  input: NoInput,
  output: LearnerPreferences,
  errors: [],
  annotations: { title: "Get settings", readOnly: true, idempotent: true },
  dependencies: [SettingsStore],
  mcp: { exposed: true, toModelOutput: (settings) => modelText(describe(settings)) }
})

// The web app sends PATCH /api/settings, which the API Worker's settings routes answer with this contract. A contract's
// own route can only be a GET or a POST, so it has none, and only the learner's own pages reach it.
export const updateSettings = defineContract("update_settings", {
  description:
    "Change the learner's settings. Send only what changes. A time zone is an IANA name such as Europe/Paris.",
  scope: "tutor:manage",
  input: UpdateSettings,
  output: LearnerPreferences,
  errors: [Declared.TextRejected],
  annotations: { title: "Change settings", readOnly: false, destructive: false, idempotent: true },
  dependencies: [SettingsStore]
})

export const Settings = Layer.mergeAll(
  getSettings.layer(() => SettingsStore.use((store) => store.get)),
  updateSettings.layer((patch) => SettingsStore.use((store) => store.update(patch)))
)
