import { DataExport } from "@tutor/ui/account/web"
import { Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { EXPORT_FILE, ExportData } from "../exportData.ts"
import { freshSignIn } from "./common.ts"

const ExportMessage = UiSchema.TaggedEnum({
  PressedStart: {},
  Saved: {},
  NeedsSignIn: {},
  Failed: { message: Schema.String }
})

const ExportState = Schema.TaggedUnion({
  Idle: {},
  Preparing: {},
  Saved: { file: Schema.String },
  Failed: { message: Schema.String }
})

const failedExport = (status: number) =>
  status === 429 ? "That's too many tries. Wait a minute and try again." : "The export didn't come through. Try again."

/** Everything recorded about the learner, as one file. One press asks for it and saves it. */
export const ExportSection = Html.component({
  name: "ExportSection",
  /** `stale`: the sign-in is too old to export with. */
  model: Schema.Struct({ state: ExportState, stale: Schema.Boolean }),
  message: ExportMessage
})
  .make({
    init: () => ({ state: ExportState.cases.Idle.make({}), stale: false }),
    update: {
      PressedStart: ($) =>
        $.model.state._tag === "Preparing"
          ? $.model
          : $.evolve({ state: ExportState.cases.Preparing.make({}), stale: false }).run(
              ExportData.make().pipe(
                Command.match({
                  onSuccess: () => ExportMessage.Saved(),
                  onFailure: ({ status }) =>
                    status === 403
                      ? ExportMessage.NeedsSignIn()
                      : ExportMessage.Failed({ message: failedExport(status) })
                })
              )
            ),
      Saved: ($) => $.evolve({ state: ExportState.cases.Saved.make({ file: EXPORT_FILE }) }),
      NeedsSignIn: ($) => $.evolve({ state: ExportState.cases.Idle.make({}), stale: true }),
      Failed: ($, { message }) => $.evolve({ state: ExportState.cases.Failed.make({ message }) })
    },
    view: (h, { stale, state }) =>
      DataExport(
        h,
        { state, onStart: ExportMessage.PressedStart() },
        stale ? freshSignIn(h, { doing: "Exporting", next: "export", tab: "data" }) : undefined
      )
  })
  .pipe(Component.provide(ExportData.layer))
