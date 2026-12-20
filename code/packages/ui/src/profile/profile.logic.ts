/** Settings: what the tutor calls the learner, the address they sign in with, and the zone their days follow. */
import type { Fact, PressableOptions, TextFieldOptions } from "@tutor/design-system/options"
import type { StatedGuessOptions } from "../stated-guess/stated-guess.logic.ts"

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
  /** The IANA zone the learner's days follow. It starts as the device's, stated as a guess. */
  readonly timeZone: string
  /** The others to offer: the device's, and the ones near it. */
  readonly zones: ReadonlyArray<string>
  readonly onName: (name: string) => M
  readonly onSave: M
  readonly onTimeZone: (zone: string) => M
}

/** A zone as people say it: "Europe/Athens" is "Athens time", "America/Argentina/Buenos_Aires" "Buenos Aires time". */
export const zoneWords = (zone: string): string => {
  const place = zone.split("/").at(-1)?.replaceAll("_", " ") ?? zone
  return zone.includes("/") ? `${place} time` : place
}

export const profileZone = <M>(o: ProfileOptions<M>): StatedGuessOptions<M> => ({
  key: `${o.key}:zone`,
  lead: "Your days follow",
  value: o.timeZone,
  readings: [...new Set([o.timeZone, ...o.zones])].map((zone) => ({ value: zone, words: zoneWords(zone) })),
  onChange: o.onTimeZone
})

export const profileFacts = ({ email }: Pick<ProfileOptions<unknown>, "email">): ReadonlyArray<Fact<string>> => [
  { label: "Email", value: email }
]

export const profileStatus = ({ state }: Pick<ProfileOptions<unknown>, "state">): string =>
  state._tag === "Saved" ? "Saved" : state._tag === "Failed" ? state.message : ""

export const profileForm = <M>(
  o: ProfileOptions<M>
): { readonly name: TextFieldOptions<M>; readonly save: PressableOptions<M> } => {
  const saving = o.state._tag === "Saving"
  const blank = o.name.trim() === ""
  return {
    name: {
      key: `${o.key}:name`,
      label: "Name",
      hint: "What the tutor calls you.",
      value: o.name,
      disabled: saving,
      error: o.state._tag === "Failed" ? o.state.message : blank ? "Type a name, even a short one." : undefined,
      onUpdate: o.onName,
      onSubmit: () => (saving || blank ? undefined : o.onSave)
    },
    save: { label: saving ? "Saving" : "Save", emphasis: "primary", disabled: saving || blank, onPress: o.onSave }
  }
}
