/** Settings: what the tutor calls the learner, the address they sign in with, and the zone their days follow. */
import type { Fact, PressableOptions, SelectFieldOptions, TextFieldOptions } from "@tutor/design-system/options"

export type ProfileState =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Saving" }
  | { readonly _tag: "Saved" }
  | { readonly _tag: "Failed"; readonly message: string }

export interface ProfileOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly state: ProfileState
  readonly name: string
  /** Shown, not changed here: it's what the learner signs in with. */
  readonly email: string
  /** The IANA zone the learner's days follow. */
  readonly timeZone: string
  /** The zones on offer: all of them where a menu holds them, and a handful where each one is a line. */
  readonly zones: ReadonlyArray<string>
  /** The device's own zone. The field names it when it isn't the one picked, as after a move. */
  readonly deviceZone?: string | undefined
  readonly onName: (name: string) => M
  readonly onSave: M
  readonly onTimeZone: (zone: string) => M
}

/** A zone by its place, so typing a city finds it: "America/Argentina/Buenos_Aires" is "Buenos Aires". */
export const zoneName = (zone: string): string => zone.split("/").at(-1)?.replaceAll("_", " ") ?? zone

/** The time zone, saved with the name. The one picked and the device's own are always on offer. */
export const profileZone = <M>(o: ProfileOptions<M>): SelectFieldOptions<M, string> => {
  const { deviceZone, onTimeZone, state, timeZone, zones } = o
  return {
    key: `${o.key}:zone`,
    label: "Time zone",
    value: timeZone,
    choices: [...new Set([timeZone, ...(deviceZone === undefined ? [] : [deviceZone]), ...zones])]
      .map((zone) => ({ value: zone, label: zoneName(zone) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    ...(deviceZone === undefined || deviceZone === timeZone
      ? {}
      : { hint: `This device is on ${zoneName(deviceZone)} time.` }),
    disabled: state._tag === "Saving",
    onPick: onTimeZone
  }
}

export const profileFacts = ({ email }: Pick<ProfileOptions<unknown>, "email">): ReadonlyArray<Fact<string>> => [
  { label: "Email", value: email }
]

/** The page's own heading, with the address signed in under it. */
export const profileHead = ({ email }: Pick<ProfileOptions<unknown>, "email">) => ({
  title: "Your profile",
  detail: `You sign in as ${email}`
})

/** Whose initials to draw: the name as it's typed, or the address until there is one. */
export const profileFace = ({ email, name }: Pick<ProfileOptions<unknown>, "name" | "email">): string =>
  name.trim() === "" ? (email.split("@")[0] ?? email) : name.trim()

export const profileStatus = ({ state }: Pick<ProfileOptions<unknown>, "state">): string =>
  state._tag === "Saved" ? "Saved" : state._tag === "Failed" ? state.message : ""

export const profileForm = <M>(
  o: ProfileOptions<M>
): { readonly name: TextFieldOptions<M>; readonly save: PressableOptions<M> } => {
  const saving = o.state._tag === "Saving"
  return {
    name: {
      key: `${o.key}:name`,
      label: "Name",
      value: o.name,
      disabled: saving,
      error: o.state._tag === "Failed" ? o.state.message : undefined,
      onUpdate: o.onName,
      onSubmit: () => (saving ? undefined : o.onSave)
    },
    save: { label: saving ? "Saving" : "Save", emphasis: "primary", disabled: saving, onPress: o.onSave }
  }
}
