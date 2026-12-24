import { type ApiFailed, needsFreshSignIn } from "@tutor/core/client"
import { TutorKey } from "@tutor/ui/account/web"
import { Redacted, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { failedWords, freshSignIn, Loaded } from "./common.ts"
import { SettingsLive } from "../live.ts"
import { ReadKeyAgain } from "@tutor/client/settingsAccess"
import { GetKeyStatus } from "@tutor/client/reads"
import { RemoveKey, SaveKey } from "@tutor/client/settings"

const KeyMessage = UiSchema.TaggedEnum({
  PressedReplace: {},
  Updated: { value: Schema.Redacted(Schema.String) },
  PressedSave: {},
  Saved: { lastFour: Schema.String },
  Refused: { reason: Schema.String },
  NeedsSignIn: {},
  PressedAskRemove: {},
  PressedRemove: {},
  Removed: {},
  FailedRemove: { error: Schema.String },
  PressedClose: {},
  PressedRetry: {}
})

/** How far the key in the dialog has got. */
const Entry = Schema.TaggedUnion({
  None: {},
  Saving: {},
  Saved: { lastFour: Schema.String },
  Invalid: { reason: Schema.String }
})

const refusedWords = ({ reason }: ApiFailed) =>
  reason === "TextRejected"
    ? "That isn't how an Anthropic key looks. Check it and paste it again."
    : failedWords("The key")

/** The learner's own Anthropic key, for the tutor to run on. It's never shown again, only its last four. */
export const KeySection = Html.component({
  name: "KeySection",
  model: Schema.Struct({
    open: Schema.NullOr(Schema.Literals(["key", "remove"])),
    entry: Entry,
    value: Schema.Redacted(Schema.String),
    /** The sign-in is too old to save a key with. */
    stale: Schema.Boolean,
    removing: Schema.Boolean,
    /** Why the key wasn't removed. */
    error: Schema.NullOr(Schema.String),
    /** The key's last four since it was changed here: `null` once it's removed. Until then the server's are shown. */
    lastFour: Schema.optional(Schema.NullOr(Schema.String))
  }),
  message: KeyMessage,
  queries: { status: { query: GetKeyStatus, args: () => ({}) } }
})
  .make({
    init: () => ({
      open: null,
      entry: Entry.cases.None.make({}),
      value: Redacted.make(""),
      stale: false,
      removing: false,
      error: null
    }),
    update: {
      PressedReplace: ($) =>
        $.evolve({ open: "key", entry: Entry.cases.None.make({}), value: Redacted.make(""), stale: false }),
      Updated: ($, { value }) => $.evolve({ value, entry: Entry.cases.None.make({}) }),
      PressedSave: ($) => {
        const typed = Redacted.value($.model.value).trim()
        if (typed === "" || $.model.entry._tag === "Saving") return $.model
        return $.evolve({ entry: Entry.cases.Saving.make({}), stale: false }).run(
          SaveKey.make({ key: Redacted.make(typed) }).pipe(
            Command.match({
              onSuccess: ({ lastFour }) => KeyMessage.Saved({ lastFour: lastFour ?? typed.slice(-4) }),
              onFailure: (error) =>
                needsFreshSignIn(error) ? KeyMessage.NeedsSignIn() : KeyMessage.Refused({ reason: refusedWords(error) })
            })
          )
        )
      },
      // The secret leaves the page once it's saved.
      Saved: ($, { lastFour }) =>
        $.evolve({ open: null, entry: Entry.cases.Saved.make({ lastFour }), value: Redacted.make(""), lastFour }),
      Refused: ($, { reason }) => $.evolve({ entry: Entry.cases.Invalid.make({ reason }) }),
      NeedsSignIn: ($) => $.evolve({ entry: Entry.cases.None.make({}), stale: true }),
      PressedAskRemove: ($) => $.evolve({ open: "remove", error: null }),
      PressedRemove: ($) =>
        $.model.removing
          ? $.model
          : $.evolve({ removing: true, error: null }).run(
              RemoveKey.make().pipe(
                Command.match({
                  onSuccess: () => KeyMessage.Removed(),
                  onFailure: () => KeyMessage.FailedRemove({ error: "The key is still here. Try again." })
                })
              )
            ),
      Removed: ($) => $.evolve({ open: null, removing: false, entry: Entry.cases.None.make({}), lastFour: null }),
      FailedRemove: ($, { error }) => $.evolve({ removing: false, error }),
      // Closed, the dialog keeps nothing that was pasted into it.
      PressedClose: ($) =>
        $.model.entry._tag === "Saving" || $.model.removing
          ? $.model
          : $.evolve({ open: null, value: Redacted.make("") }),
      PressedRetry: ($) => $.run(ReadKeyAgain.make())
    },
    view: (h, model) =>
      Loaded(
        h,
        h.queries.status,
        { what: "your Anthropic key", tab: "connections", onRetry: KeyMessage.PressedRetry() },
        ({ configured, lastFour }) =>
          TutorKey(
            h,
            {
              key: "tutor-key",
              state: model.entry,
              lastFour: model.lastFour === undefined ? (configured ? lastFour : null) : model.lastFour,
              value: model.value,
              open: model.open,
              removing: model.removing,
              error: model.error ?? undefined,
              onUpdate: (value) => KeyMessage.Updated({ value }),
              onSave: KeyMessage.PressedSave(),
              onReplace: KeyMessage.PressedReplace(),
              onAskRemove: KeyMessage.PressedAskRemove(),
              onRemove: KeyMessage.PressedRemove(),
              onClose: KeyMessage.PressedClose()
            },
            model.stale ? freshSignIn(h, { doing: "Saving a key", next: "save it", tab: "connections" }) : undefined
          )
      )
  })
  .pipe(Component.provide(SettingsLive))
