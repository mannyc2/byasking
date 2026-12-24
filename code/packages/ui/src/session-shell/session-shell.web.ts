import { Announce, Band, Row, Skeleton, Span, stack } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { AnswerBar } from "../answer-bar/answer-bar.web.ts"
import { Caption } from "../caption/caption.web.ts"
import { Citation } from "../citation/citation.view.ts"
import { KeyHints } from "../key-hints/key-hints.web.ts"
import { LeaseNotice } from "../lease-notice/lease-notice.view.ts"
import { ReplayBanner } from "../replay-banner/replay-banner.view.ts"
import { SessionBar } from "../session-bar/session-bar.web.ts"
import { Stage } from "../stage/stage.web.ts"
import { TutorWaiting } from "../tutor-waiting/tutor-waiting.view.ts"
import {
  type SessionShellOptions,
  type SessionSlots,
  type SessionView,
  sessionView,
  INSPECTOR_LABEL,
  STAGE_HEIGHT,
  STARTING
} from "./session-shell.logic.ts"
import { webKit } from "../kit/kit.web.ts"

type Slots<M> = SessionSlots<View.Content<M, never>>

/** Under the picture, in one column: what the tutor says, what it's from, and where the learner answers. */
const Dock = <M>(h: Html.H<M>, view: SessionView<M>, starting: boolean, { change, choices, status }: Slots<M>) =>
  h.div.class("c-sess-dock").children(
    change !== undefined && h.div.class("c-sess-change").children(change),
    h.div.class("c-sess-captions").children(
      starting && Span(h, { role: "small", tone: "quiet" }).children(STARTING),
      view.captions.map((caption, i) => Caption(h, caption).key(`caption-${i}`)),
      TutorWaiting(webKit(h), view.waiting),
      view.sources.length > 0 &&
        Row(h, { gap: 2, wrap: true })
          .class("c-sess-sources")
          .children(view.sources.map((source) => Citation(webKit(h), source)))
    ),
    status !== undefined && h.div.class("c-sess-status").children(status),
    view.takesAnswers && choices !== undefined && h.div.class("c-sess-answer").children(choices),
    view.answer !== undefined && AnswerBar(h, view.answer)
  )

/** The picture and the words under it are one sheet, so there's one thing on the page to look at. */
const Sheet = <M>(h: Html.H<M>, o: SessionShellOptions<M>, view: SessionView<M>, slots: Slots<M>) => {
  if (view.stage === undefined) {
    return (
      slots.summary !== undefined &&
      h.div.class("c-sess-sheet").children(h.div.class("c-sess-summary").children(slots.summary))
    )
  }
  const starting = o.state._tag === "Starting"
  return h.div
    .class("c-sess-sheet")
    .children(
      Stage(h, view.stage, starting ? Skeleton(h, { height: STAGE_HEIGHT }) : slots.scene),
      Dock(h, view, starting, slots)
    )
}

export const SessionShell = <M>(h: Html.H<M>, o: SessionShellOptions<M>, slots: Slots<M>) => {
  const { state } = o
  const view = sessionView(o)
  const inspector = view.inspector && slots.inspector !== undefined
  return h.div
    .class("c-sess")
    .attrs({
      "data-layout": o.layout,
      "data-session": state._tag,
      "data-inspector": inspector ? "" : undefined
    })
    .children(
      SessionBar(h, { ...view.bar, steps: view.dots }),
      // The work and the panel beside it. The work keeps its place in the page whether the panel is open or not.
      h.div.class("c-sess-body").children(
        stack(h.div.class("c-sess-main"), { gap: 3 }).children(
          view.band !== undefined && Band(h, view.band),
          view.replay !== undefined && ReplayBanner(webKit(h), view.replay),
          state._tag === "LeasedElsewhere" && LeaseNotice(webKit(h), state),
          Sheet(h, o, view, slots),
          view.keyLine &&
            h.div.class("c-sess-keys").children(
              view.keys.length > 0 &&
                KeyHints(h, {
                  form: "inline",
                  keys: view.keys,
                  mac: o.mac
                })
            ),
          Announce(h, { text: view.announcement })
        ),
        inspector && h.aside.class("c-sess-inspector").attr("aria-label", INSPECTOR_LABEL).children(slots.inspector)
      )
    )
}
