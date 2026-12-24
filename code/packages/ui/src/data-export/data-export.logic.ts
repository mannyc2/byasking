/** Settings: a copy of everything the tutor keeps about the learner. One press makes the file and saves it. */
import type { PressableOptions } from "@tutor/design-system/options"

export type DataExportState =
  | { readonly _tag: "Idle" }
  | { readonly _tag: "Preparing" }
  /** The file is on the device, under this name. */
  | { readonly _tag: "Saved"; readonly file: string }
  | { readonly _tag: "Failed"; readonly message: string }

export interface DataExportOptions<M> {
  readonly state: DataExportState
  readonly onStart: M
}

export const exportTitle = "Export your data"
export const exportIntro = "Your courses, levels, reviews and sessions, in one file."

/** Where the export stands, in a sentence under the intro. */
export const exportWords = (state: DataExportState): string | undefined => {
  switch (state._tag) {
    case "Idle":
      return undefined
    case "Preparing":
      return "This can take a minute. Stay here until it's saved."
    case "Saved":
      return `Saved as ${state.file}.`
    case "Failed":
      return state.message
  }
}

export const exportButton = <M>({ onStart, state }: DataExportOptions<M>): PressableOptions<M> => {
  const busy = state._tag === "Preparing"
  return { label: busy ? "Exporting" : "Export", disabled: busy, onPress: onStart }
}
