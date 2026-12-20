/**
 * A copy of everything the tutor keeps about the learner. The phone reads
 * the events a page at a time, makes the file's text, and hands it to the
 * share sheet, which saves it to Files, mails it, or anything else.
 */
import { Native } from "@effect/ui-native"
import { Share } from "@effect/ui-native/kit"
import { Pressable, Stack, Text, Time } from "@tutor/design-system/native"
import { exportIntro } from "@tutor/ui/account/logic"
import { DateTime, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { PrepareExport, PreparedExport, SettingsLive } from "../../services/settings.ts"
import { failedWords } from "./common.ts"

const ExportMessage = UiSchema.TaggedEnum({
  PressedPrepare: {},
  Prepared: { prepared: PreparedExport },
  Failed: { message: Schema.String },
  PressedShare: {}
})
type ExportMessage = typeof ExportMessage.Type

const ExportState = Schema.TaggedUnion({
  Idle: {},
  Preparing: {},
  Ready: { prepared: PreparedExport },
  Failed: { message: Schema.String }
})
type ExportState = typeof ExportState.Type

const EXPORT_TITLE = "Socratic Tutor export"

const eventWords = (count: number) => (count === 1 ? "1 event" : `${count} events`)

const shareText = (text: string) =>
  Share.Share.make({ message: text, title: EXPORT_TITLE, subject: EXPORT_TITLE }).pipe(Command.asNoop)

/** A prepared copy is offered for an hour, then a new one is made. */
const expired = (state: ExportState, now: DateTime.Zoned) =>
  state._tag === "Ready" && DateTime.toEpochMillis(state.prepared.expiresAt) <= DateTime.toEpochMillis(now)

export const ExportSection = Native.component({
  name: "ExportSection",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: ExportState,
  message: ExportMessage
})
  .make({
    init: () => ExportState.cases.Idle.make({}),
    update: {
      PressedPrepare: ($) =>
        $.model._tag === "Preparing"
          ? $.model
          : $.set(ExportState.cases.Preparing.make({})).run(
              PrepareExport.make().pipe(
                Command.match({
                  onSuccess: (prepared) => ExportMessage.Prepared({ prepared }),
                  onFailure: ({ status }) => ExportMessage.Failed({ message: failedWords(status, "The export") })
                })
              )
            ),
      // Ready, it goes straight to the share sheet: preparing it was asking for it.
      Prepared: ($, { prepared }) => $.set(ExportState.cases.Ready.make({ prepared })).run(shareText(prepared.text)),
      Failed: ($, { message }) => ExportState.cases.Failed.make({ message }),
      PressedShare: ($) => ($.model._tag === "Ready" ? $.run(shareText($.model.prepared.text)) : $.model)
    },
    view: (h, state) => {
      const { now } = h.props
      const stale = expired(state, now)
      const ready = state._tag === "Ready" && !stale
      const preparing = state._tag === "Preparing"
      return Stack(h, { gap: 4 }).children(
        Text(h, { tone: "quiet" }).children(exportIntro),
        preparing && Text(h).children("Preparing your export. It can take a minute."),
        state._tag === "Ready" &&
          !stale &&
          Text(h).children(
            `Your export is ready, with ${eventWords(state.prepared.events)}. It's offered until `,
            Time(h, { at: state.prepared.expiresAt, now }),
            "."
          ),
        stale && Text(h).children("That copy is no longer offered. Prepare a new one to share it."),
        state._tag === "Failed" && Text(h).prop("role", "alert").children(state.message),
        ready
          ? Pressable<ExportMessage>(h, {
              label: "Share export",
              icon: "open",
              emphasis: "primary",
              onPress: ExportMessage.PressedShare()
            })
          : Pressable<ExportMessage>(h, {
              label: preparing ? "Preparing" : stale ? "Prepare a new export" : "Prepare an export",
              emphasis: "primary",
              disabled: preparing,
              onPress: ExportMessage.PressedPrepare()
            })
      )
    }
  })
  .pipe(Component.provide(SettingsLive))
