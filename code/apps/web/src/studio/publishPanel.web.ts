/**
 * Sharing the course: who can open it, the owner's word on the rights to its texts before it goes public, what the
 * new version changes, and how many learners are on it, as totals and nothing more.
 */
import type { Visibility } from "@tutor/core/capabilities/catalogue"
import { Effect, Layer, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { notThereYet } from "../services/http.ts"
import { sharePath, StudioApi } from "./api.ts"
import { publishRefusal, shareUrl } from "./publishPanel.logic.ts"
import {
  CopyState,
  emptyPublish,
  PublishMessage,
  PublishModel,
  PublishProps,
  PublishState
} from "./publishPanel.model.ts"
import { publishView } from "./publishPanel.view.ts"
import { StudioCounts, StudioDetails, StudioSources } from "./reads.ts"
import { Clipboard, PublishStudio } from "./writes.ts"

/** The course's address, whole, to the clipboard. */
const CopyLink = Command.make("CopyStudioLink", { args: { path: Schema.String }, mode: "switch" }, ({ path }) =>
  Effect.gen(function* () {
    const clipboard = yield* Clipboard
    yield* clipboard.write(shareUrl(globalThis.location.origin, path))
  }).pipe(Effect.match({ onSuccess: () => PublishMessage.Copied(), onFailure: () => PublishMessage.FailedCopy() }))
)

/** What it is shared as: the owner's pick, else what the last publish or the catalogue says. */
const sharedAs = (
  model: PublishModel,
  details: AsyncResult.AsyncResult<{ readonly course: { readonly visibility: Visibility } }, unknown>
) =>
  model.visibility ??
  (model.state._tag === "Published"
    ? model.state.visibility
    : AsyncResult.isSuccess(details)
      ? details.value.course.visibility
      : null)

export const StudioPublishPanelNoDeps = Html.component({
  name: "StudioPublishPanel",
  props: PublishProps,
  model: PublishModel,
  message: PublishMessage,
  queries: {
    details: { query: StudioDetails, args: ({ props }) => ({ courseId: props.courseId }) },
    counts: { query: StudioCounts, args: ({ props }) => ({ courseId: props.courseId }) },
    sources: { query: StudioSources, args: ({ props }) => ({ courseId: props.courseId }) }
  }
}).make({
  init: () => emptyPublish,
  update: {
    PickedVisibility: ($, { value }) => $.evolve({ visibility: value, state: PublishState.Idle() }),
    ToggledRights: ($, { checked }) => $.evolve({ rights: checked, state: PublishState.Idle() }),
    TypedSummary: ($, { value }) => $.evolve({ summary: value }),
    PressedPublish: ($) => {
      const { rights, state, summary } = $.model
      if (state._tag === "Publishing") return $.model
      const visibility = sharedAs($.model, $.queries.details)
      const reason = publishRefusal(visibility, rights)
      if (visibility === null || reason !== null) {
        return $.evolve({ state: PublishState.Refused({ reason: reason ?? "Pick who can open it first." }) })
      }
      return $.evolve({ state: PublishState.Publishing() }).run(
        PublishStudio.make({ courseId: $.props.courseId, visibility, rightsConfirmed: rights, summary }).pipe(
          Command.match({
            onSuccess: (course) => PublishMessage.Published({ version: course.version, visibility: course.visibility }),
            onFailure: ({ status }) => PublishMessage.FailedPublish({ status })
          })
        )
      )
    },
    Published: ($, { version, visibility }) =>
      $.evolve({ state: PublishState.Published({ version, visibility }), visibility: null, summary: "" }),
    FailedPublish: ($, { status }) =>
      $.evolve({ state: notThereYet(status) ? PublishState.Unavailable() : PublishState.Failed({ status }) }),
    PressedCopy: ($) => $.evolve({ copy: CopyState.Idle() }).run(CopyLink.make({ path: sharePath($.props.courseId) })),
    Copied: ($) => $.evolve({ copy: CopyState.Copied() }),
    FailedCopy: ($) => $.evolve({ copy: CopyState.Failed() })
  },
  view: (h, model) =>
    publishView(h, h.props.skills, model, sharedAs(model, h.queries.details), {
      details: h.queries.details,
      counts: h.queries.counts,
      sources: h.queries.sources
    })
})

export const StudioPublishPanel = StudioPublishPanelNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(PublishStudio.layer, StudioDetails.layer, StudioCounts.layer, StudioSources.layer).pipe(
      Layer.provide(StudioApi.layer)
    )
  )
)
