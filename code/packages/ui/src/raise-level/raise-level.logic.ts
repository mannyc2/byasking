/**
 * The learner says they know a skill already. The tutor raises the level if the evidence is there, and otherwise
 * shows the same checklist an agent gets.
 */
import type { PressableOptions } from "@tutor/design-system/options"
import { type Level, levelMeanings } from "@tutor/domain"
import { type MissingEvidenceOptions, missingWords } from "../level/level.logic.ts"

export type RaiseLevelState =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Requesting" }
  /** Not raised: what the next level still needs. */
  | { readonly _tag: "Refused"; readonly missing: MissingEvidenceOptions }
  | { readonly _tag: "Raised"; readonly to: Level }
  /** The level changed somewhere else since the page opened, so asking would be about an old one. */
  | { readonly _tag: "Stale" }

export interface RaiseLevelOptions<M> {
  /** The skill: "Recollection". */
  readonly skill: string
  readonly level: Level
  readonly state: RaiseLevelState
  readonly onRequest: M
  /** Loads the level again, after `Stale`. */
  readonly onReload: M
}

export const RAISE_LABEL = "I know this, raise it"

const TOP = levelMeanings.length - 1

/** The button for each state. Never the page's primary: practising is. `undefined` once there's nothing to ask. */
export const raiseButton = <M>(o: RaiseLevelOptions<M>): PressableOptions<M> | undefined => {
  switch (o.state._tag) {
    case "Idle":
    case "Refused":
      return o.level >= TOP ? undefined : { label: RAISE_LABEL, icon: "rise", onPress: o.onRequest }
    case "Requesting":
      return { label: "Asking the tutor", disabled: true }
    case "Raised":
      return undefined
    case "Stale":
      return { label: "Load it again", icon: "replay", onPress: o.onReload }
  }
}

/** The line under the button. */
export const raiseWords = <M>(o: RaiseLevelOptions<M>): string | undefined => {
  switch (o.state._tag) {
    case "Idle":
      return o.level >= TOP ? "This is the top level." : undefined
    case "Requesting":
      return undefined
    case "Refused":
      return "The tutor can't raise it yet."
    case "Raised":
      return `Raised to level ${o.state.to}, ${levelMeanings[o.state.to] ?? ""}.`
    case "Stale":
      return "Your level changed since this page opened. Load it again to see where it is now."
  }
}

/** What screen readers hear as it changes. Empty while nothing has. */
export const raiseAnnouncement = <M>(o: RaiseLevelOptions<M>): string => {
  switch (o.state._tag) {
    case "Idle":
      return ""
    case "Requesting":
      return "Asking the tutor"
    case "Refused":
      return `Not raised. ${missingWords(o.state.missing)}`
    default:
      return raiseWords(o) ?? ""
  }
}
