import { OpenTui } from "@effect/ui-opentui"
import { Stack, Text } from "@tutor/design-system/tui"
import { DataExport } from "@tutor/ui/account/tui"
import { Schema } from "effect"
import { Command, UiSchema } from "effect/ui"
import { SaveExport } from "../../exportData.ts"
import { Problem } from "../parts.ts"

const Message = UiSchema.TaggedEnum({
  PressedStart: {},
  Saved: { path: Schema.String },
  Failed: { error: Schema.String }
})

/** Everything recorded about the learner, as one file in the folder they started from. */
export const ExportTab = OpenTui.component({
  name: "ExportTab",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({
    preparing: Schema.Boolean,
    /** Where the last export went. */
    path: Schema.NullOr(Schema.String),
    error: Schema.NullOr(Schema.String)
  }),
  message: Message
}).make({
  init: () => ({ preparing: false, path: null, error: null }),
  update: {
    PressedStart: ($) =>
      $.model.preparing
        ? $.model
        : $.evolve({ preparing: true, path: null, error: null }).run(
            SaveExport.make().pipe(
              Command.match({
                onSuccess: ({ path }) => Message.Saved({ path }),
                onFailure: (error) =>
                  Message.Failed({
                    error: error._tag === "NotKept" ? error.message : "The export didn't come through. Try again."
                  })
              })
            )
          ),
    Saved: ($, { path }) => $.evolve({ preparing: false, path }),
    Failed: ($, { error }) => $.evolve({ preparing: false, error })
  },
  view: (h, { error, path, preparing }) =>
    Stack(h, { gap: 4 }).children(
      DataExport(h, {
        now: h.props.now,
        state: preparing ? { _tag: "Preparing" } : { _tag: "Idle" },
        onStart: Message.PressedStart()
      }),
      path !== null && Text(h).attr("role", "status").children(`✓ Saved as ${path}`),
      Problem(h, error)
    )
})
