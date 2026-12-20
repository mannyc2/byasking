/** Settings: a copy of everything the tutor keeps about the learner, made on request, once an hour at most. */
import type { NavLinkOptions, PressableOptions } from "@tutor/design-system/options"
import { DateTime } from "effect"

export type DataExportState =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Preparing" }
  /** `url` works until `expiresAt`. */
  | { readonly _tag: "Ready"; readonly url: string; readonly expiresAt: DateTime.DateTime }
  | { readonly _tag: "Expired" }
  /** One an hour: the next can start at `until`. */
  | { readonly _tag: "Limited"; readonly until: DateTime.DateTime }

export interface DataExportOptions<M> {
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  readonly state: DataExportState
  readonly onStart: M
}

export const exportIntro =
  "A copy of everything the tutor keeps about you: your courses, levels, reviews and sessions, as files you can open anywhere."

/** What's said under the intro, before any time in it. */
export const exportWords = (state: DataExportState): string | undefined => {
  switch (state._tag) {
    case "Idle":
      return undefined
    case "Preparing":
      return "Preparing your export. It can take a few minutes, and you can leave this page meanwhile."
    case "Ready":
      return "Your export is ready. The link stops working"
    case "Expired":
      return "The download link has expired. Prepare a new export to get another."
    case "Limited":
      return "You can prepare one export an hour. The next can start"
  }
}

/** True once a time limit has passed, so the button works again without the page asking. */
const passed = (at: DateTime.DateTime, now: DateTime.Zoned) => DateTime.toEpochMillis(at) <= DateTime.toEpochMillis(now)

/** The one thing to do: a download once it's ready, and a button otherwise. */
export const exportAction = <M>({
  now,
  onStart,
  state
}: DataExportOptions<M>):
  | { readonly _tag: "Download"; readonly link: NavLinkOptions }
  | { readonly _tag: "Start"; readonly press: PressableOptions<M> } => {
  switch (state._tag) {
    case "Ready":
      return { _tag: "Download", link: { label: "Download export", href: state.url, emphasis: "primary" } }
    case "Preparing":
      return { _tag: "Start", press: { label: "Preparing", emphasis: "primary", disabled: true, onPress: onStart } }
    case "Expired":
      return { _tag: "Start", press: { label: "Prepare a new export", emphasis: "primary", onPress: onStart } }
    case "Limited":
      return {
        _tag: "Start",
        press: {
          label: "Prepare an export",
          emphasis: "primary",
          disabled: !passed(state.until, now),
          onPress: onStart
        }
      }
    case "Idle":
      return { _tag: "Start", press: { label: "Prepare an export", emphasis: "primary", onPress: onStart } }
  }
}

/** What a screen reader hears as the export moves along. */
export const exportStatus = (state: DataExportState): string => {
  switch (state._tag) {
    case "Preparing":
      return "Preparing your export"
    case "Ready":
      return "Your export is ready to download"
    case "Expired":
      return "The download link has expired"
    case "Idle":
    case "Limited":
      return ""
  }
}
