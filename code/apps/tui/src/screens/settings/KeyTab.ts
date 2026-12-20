import { OpenTui } from "@effect/ui-opentui"
import type { KeyStatus } from "@tutor/core/ports/KeyVault"
import type { TutorKeyState } from "@tutor/ui/account/logic"
import { TutorKey } from "@tutor/ui/account/tui"
import { Effect, Redacted, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { GetKeyStatus, GetSite, RemoveKey, SaveKey } from "../../settings.ts"
import { failedWords, Loaded } from "./common.ts"

const Message = UiSchema.TaggedEnum({
  Updated: { value: Schema.Redacted(Schema.String) },
  PressedSave: {},
  PressedReplace: {},
  PressedRemove: {},
  Saved: { lastFour: Schema.String },
  Removed: {},
  Refused: { reason: Schema.String },
  PressedRetry: {}
})

/** What the tab shows over what the server says, while the learner is changing it. */
const Local = Schema.TaggedUnion({
  Server: {},
  Editing: {},
  Saving: {},
  Saved: { lastFour: Schema.String },
  Invalid: { reason: Schema.String }
})

const ReadAgain = Command.make("ReadKeyAgain", {}, () => Effect.as(GetKeyStatus.invalidate(), Component.noop))

const NOT_A_KEY = "That isn't an Anthropic key. Keys start with sk-ant-. Check it and paste it again."

const stateOf = (local: typeof Local.Type, { configured, lastFour }: KeyStatus): TutorKeyState => {
  if (local._tag === "Server") return configured && lastFour !== null ? { _tag: "Saved", lastFour } : { _tag: "None" }
  return local._tag === "Editing" ? { _tag: "None" } : local
}

/** The learner's own Anthropic key, for the tutor to run on. It's never shown again, only its last four. */
export const KeyTab = OpenTui.component({
  name: "KeyTab",
  model: Schema.Struct({ local: Local, value: Schema.Redacted(Schema.String) }),
  message: Message,
  queries: {
    status: { query: GetKeyStatus, args: () => ({}) },
    site: { query: GetSite, args: () => ({}) }
  }
}).make({
  init: () => ({ local: Local.cases.Server.make({}), value: Redacted.make("") }),
  update: {
    Updated: ($, { value }) => $.evolve({ value, local: Local.cases.Editing.make({}) }),
    PressedSave: ($) => {
      const typed = Redacted.value($.model.value).trim()
      const { site } = $.queries
      if (typed === "" || $.model.local._tag === "Saving") return $.model
      return $.evolve({ local: Local.cases.Saving.make({}) }).run(
        SaveKey.make({ key: Redacted.make(typed) }).pipe(
          Command.match({
            onSuccess: ({ lastFour }) => Message.Saved({ lastFour: lastFour ?? typed.slice(-4) }),
            onFailure: (error) =>
              Message.Refused({
                reason:
                  error.status === 400 || error.status === 422
                    ? NOT_A_KEY
                    : failedWords(error, { what: "The key", tab: "key", site })
              })
          })
        )
      )
    },
    PressedReplace: ($) => $.evolve({ local: Local.cases.Editing.make({}), value: Redacted.make("") }),
    PressedRemove: ($) => {
      const { site } = $.queries
      return $.run(
        RemoveKey.make().pipe(
          Command.match({
            onSuccess: () => Message.Removed(),
            onFailure: (error) => Message.Refused({ reason: failedWords(error, { what: "The key", tab: "key", site }) })
          })
        )
      )
    },
    // The secret leaves the screen once it's saved.
    Saved: ($, { lastFour }) => $.evolve({ local: Local.cases.Saved.make({ lastFour }), value: Redacted.make("") }),
    Removed: ($) => $.evolve({ local: Local.cases.Editing.make({}), value: Redacted.make("") }),
    Refused: ($, { reason }) => $.evolve({ local: Local.cases.Invalid.make({ reason }) }),
    PressedRetry: ($) => $.run(ReadAgain.make())
  },
  view: (h, model) =>
    Loaded(h, h.queries.status, { what: "your tutor key", onRetry: Message.PressedRetry() }, (saved) =>
      TutorKey(h, {
        key: "tutor-key",
        state: stateOf(model.local, saved),
        value: model.value,
        onUpdate: (value) => Message.Updated({ value }),
        onSave: Message.PressedSave(),
        onReplace: Message.PressedReplace(),
        onRemove: Message.PressedRemove()
      })
    )
})
