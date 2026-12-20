/** The learner's own Anthropic key, for the tutor to run on. It's never shown again, only how it ends. */
import { Native } from "@effect/ui-native"
import type { TutorKeyState } from "@tutor/ui/account/logic"
import { TutorKey } from "@tutor/ui/account/native"
import { Effect, Redacted, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { RemoveKey, SaveKey, SettingsLive } from "../../services/settings.ts"
import { GetKeyStatus, type KeyStatus } from "../../services/settingsApi.ts"
import { failedWords, isNotThereYet, Loaded, NotYet } from "./common.ts"

const KeyMessage = UiSchema.TaggedEnum({
  Updated: { value: Schema.Redacted(Schema.String) },
  PressedSave: {},
  PressedReplace: {},
  PressedRemove: {},
  Saved: { lastFour: Schema.String },
  Removed: {},
  Refused: { reason: Schema.String },
  PressedRetry: {}
})

/** What the section shows over what the server says, while the learner is changing it. */
const Local = Schema.TaggedUnion({
  Server: {},
  Editing: {},
  Saving: {},
  Saved: { lastFour: Schema.String },
  Invalid: { reason: Schema.String }
})

const ReadAgain = Command.make("ReadKeyAgain", {}, () => Effect.as(GetKeyStatus.invalidate(), Component.noop))

/** A key refused with 400 or 422 is one that isn't Anthropic's. */
const refusedWords = (status: number) =>
  status === 400 || status === 422
    ? "That isn't an Anthropic API key. Keys start with sk-ant-. Check it and paste it again."
    : failedWords(status, "The key")

const stateOf = (local: typeof Local.Type, { configured, lastFour }: KeyStatus): TutorKeyState => {
  switch (local._tag) {
    case "Server":
      return configured && lastFour !== null ? { _tag: "Saved", lastFour } : { _tag: "None" }
    case "Editing":
      return { _tag: "None" }
    default:
      return local
  }
}

export const KeySection = Native.component({
  name: "KeySection",
  model: Schema.Struct({ local: Local, value: Schema.Redacted(Schema.String) }),
  message: KeyMessage,
  queries: { status: { query: GetKeyStatus, args: () => ({}) } }
})
  .make({
    init: () => ({ local: Local.cases.Server.make({}), value: Redacted.make("") }),
    update: {
      Updated: ($, { value }) => $.evolve({ value, local: Local.cases.Editing.make({}) }),
      PressedSave: ($) => {
        const typed = Redacted.value($.model.value).trim()
        if (typed === "" || $.model.local._tag === "Saving") return $.model
        return $.evolve({ local: Local.cases.Saving.make({}) }).run(
          SaveKey.make({ key: Redacted.make(typed) }).pipe(
            Command.match({
              onSuccess: ({ lastFour }) => KeyMessage.Saved({ lastFour: lastFour ?? typed.slice(-4) }),
              onFailure: ({ status }) => KeyMessage.Refused({ reason: refusedWords(status) })
            })
          )
        )
      },
      PressedReplace: ($) => $.evolve({ local: Local.cases.Editing.make({}), value: Redacted.make("") }),
      PressedRemove: ($) =>
        $.run(
          RemoveKey.make().pipe(
            Command.match({
              onSuccess: () => KeyMessage.Removed(),
              onFailure: ({ status }) => KeyMessage.Refused({ reason: failedWords(status, "The key") })
            })
          )
        ),
      // The secret leaves the phone's memory once it's saved.
      Saved: ($, { lastFour }) => $.evolve({ local: Local.cases.Saved.make({ lastFour }), value: Redacted.make("") }),
      Removed: ($) => $.evolve({ local: Local.cases.Editing.make({}), value: Redacted.make("") }),
      Refused: ($, { reason }) => $.evolve({ local: Local.cases.Invalid.make({ reason }) }),
      PressedRetry: ($) => $.run(ReadAgain.make())
    },
    view: (h, model) => {
      const { status } = h.queries
      if (AsyncResult.isFailure(status) && isNotThereYet(status.cause)) return NotYet(h, "Your tutor key")
      return Loaded(
        h,
        status,
        { what: "your tutor key", tab: "key", onRetry: KeyMessage.PressedRetry(), missing: "Your tutor key" },
        (saved) =>
          TutorKey(h, {
            key: "tutor-key",
            state: stateOf(model.local, saved),
            value: model.value,
            onUpdate: (value) => KeyMessage.Updated({ value }),
            onSave: KeyMessage.PressedSave(),
            onReplace: KeyMessage.PressedReplace(),
            onRemove: KeyMessage.PressedRemove()
          })
      )
    }
  })
  .pipe(Component.provide(SettingsLive))
