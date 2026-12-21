import { NavLink, Notice, Stack, Text } from "@tutor/design-system/web"
import type { DataExportState } from "@tutor/ui/account/logic"
import { DataExport } from "@tutor/ui/account/web"
import { DateTime, Layer, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute, signInHref } from "../../routes.ts"
import { PrepareExport, SaveExport } from "../exportData.ts"
import { ReadsLive } from "../queries.ts"

const ExportMessage = UiSchema.TaggedEnum({
  PressedStart: {},
  Prepared: { url: Schema.String, expiresAt: Schema.DateTimeUtc },
  FailedExport: { status: Schema.Int },
  PressedDownload: {}
})

const ExportState = Schema.TaggedUnion({
  Idle: {},
  Preparing: {},
  Ready: { url: Schema.String, expiresAt: Schema.DateTimeUtc },
  Limited: { until: Schema.DateTimeUtc }
})

/** How long the server makes a learner wait between exports, once it says they've asked too often. */
const WAIT = { hours: 1 }

/** After signing in again the learner comes back to this tab, to press export once more. */
const backHere = signInHref(AppRoute.Settings.href({ search: { tab: "export" } }))

/** The server's file needs a sign-in from the last ten minutes, so someone else at this computer can't take it. */
const FreshSignIn = <M>(h: Html.H<M>) =>
  Stack(h, { gap: 3 }).children(
    Notice(h, {
      text: "Exporting needs a sign-in from the last ten minutes.",
      detail: "Sign in again, and you'll come back here to export."
    }),
    NavLink(h, { label: "Sign in again", href: backHere, emphasis: "primary" }).attr("rel", "external")
  )

/** Everything recorded about the learner, as one file. Pressing the button saves it, and the link saves it again. */
export const ExportTab = Html.component({
  name: "ExportTab",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({ state: ExportState, failed: Schema.Boolean, stale: Schema.Boolean }),
  message: ExportMessage
})
  .make({
    init: () => ({ state: ExportState.cases.Idle.make({}), failed: false, stale: false }),
    update: {
      PressedStart: ($) =>
        $.model.state._tag === "Preparing"
          ? $.model
          : $.evolve({ state: ExportState.cases.Preparing.make({}), failed: false, stale: false }).run(
              PrepareExport.make().pipe(
                Command.match({
                  onSuccess: (prepared) => ExportMessage.Prepared(prepared),
                  onFailure: ({ status }) => ExportMessage.FailedExport({ status })
                })
              )
            ),
      Prepared: ($, { expiresAt, url }) => $.evolve({ state: ExportState.cases.Ready.make({ url, expiresAt }) }),
      FailedExport: ($, { status }) =>
        status === 429
          ? $.evolve({
              state: ExportState.cases.Limited.make({ until: DateTime.add(DateTime.toUtc($.props.now), WAIT) })
            })
          : $.evolve({ state: ExportState.cases.Idle.make({}), failed: status !== 403, stale: status === 403 }),
      PressedDownload: ($) =>
        $.model.state._tag === "Ready" ? $.run(SaveExport.make({ url: $.model.state.url })) : $.model
    },
    view: (h, model) => {
      const { now } = h.props
      const { state } = model
      // Past its time the file is offered no more, and the button makes a new one.
      const shown: DataExportState =
        state._tag === "Ready" && DateTime.isLessThanOrEqualTo(state.expiresAt, now) ? { _tag: "Expired" } : state
      const panel = DataExport(h, { now, state: shown, onStart: ExportMessage.PressedStart() })
      return Stack(h, { gap: 3 }).children(
        // The link's address is a `blob:` one, which the router would open as a page of the app. Pressing it saves.
        shown._tag === "Ready"
          ? h.div.on("click", () => ExportMessage.PressedDownload(), { preventDefault: true }).children(panel)
          : panel,
        model.stale && FreshSignIn(h),
        model.failed && Text(h).attr("role", "alert").children("The export didn't come through. Try again.")
      )
    }
  })
  .pipe(Component.provide(PrepareExport.layer.pipe(Layer.provideMerge(ReadsLive))))
