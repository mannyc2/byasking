import { OpenTui } from "@effect/ui-opentui"
import { DataExport } from "@tutor/ui/account/tui"
import { Schema } from "effect"
import { Command, UiSchema } from "effect/ui"
import { SaveExport } from "../../exportData.ts"

const Message = UiSchema.TaggedEnum({
  PressedStart: {},
  Saved: { path: Schema.String },
  Failed: { message: Schema.String }
})

const ExportState = Schema.TaggedUnion({
  Idle: {},
  Preparing: {},
  /** Where the last export went. */
  Saved: { file: Schema.String },
  Failed: { message: Schema.String }
})

/** Everything recorded about the learner, as one file in the folder they started from. */
export const ExportTab = OpenTui.component({
  name: "ExportTab",
  model: ExportState,
  message: Message
}).make({
  init: () => ExportState.cases.Idle.make({}),
  update: {
    PressedStart: ($) =>
      $.model._tag === "Preparing"
        ? $.model
        : $.set(ExportState.cases.Preparing.make({})).run(
            SaveExport.make().pipe(
              Command.match({
                onSuccess: ({ path }) => Message.Saved({ path }),
                onFailure: (error) =>
                  Message.Failed({
                    message: error._tag === "NotKept" ? error.message : "The export didn't come through. Try again."
                  })
              })
            )
          ),
    Saved: ($, { path }) => ExportState.cases.Saved.make({ file: path }),
    Failed: ($, { message }) => ExportState.cases.Failed.make({ message })
  },
  view: (h, state) => DataExport(h, { state, onStart: Message.PressedStart() })
})
