import { Announce, Band, Box, Row, Skeleton, stack, Stack } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { LiveDot } from "../agent-activity/agent-activity.web.ts"
import { AnswerBar } from "../answer-bar/answer-bar.web.ts"
import { Caption } from "../caption/caption.web.ts"
import { KeyHints } from "../key-hints/key-hints.web.ts"
import { LeaseNotice } from "../lease-notice/lease-notice.web.ts"
import { ReplayBanner } from "../replay-banner/replay-banner.web.ts"
import { SessionBar } from "../session-bar/session-bar.web.ts"
import { Stage } from "../stage/stage.web.ts"
import { StepDots } from "../step-dots/step-dots.web.ts"
import { TutorWaiting } from "../tutor-waiting/tutor-waiting.web.ts"
import {
  type SessionShellOptions,
  type SessionSlots,
  type SessionView,
  sessionView,
  INSPECTOR_LABEL,
  STAGE_HEIGHT,
  STARTING
} from "./session-shell.logic.ts"

const Foot = <M>(
  h: Html.H<M>,
  { captions, dots, waiting }: SessionView<M>,
  starting: boolean,
  change: View.Content<M, never> | undefined
) =>
  Stack(h, { gap: 4 }).children(
    change !== undefined && h.div.class("c-sess-change").children(change),
    stack(h.div.class("c-sess-captions"), { gap: 2 }).children(
      starting && Row(h, { justify: "center" }).children(LiveDot(h, { words: STARTING, connecting: true })),
      captions.map((caption, i) => Caption(h, caption).key(`caption-${i}`)),
      TutorWaiting(h, waiting)
    ),
    dots !== undefined && Row(h, { justify: "center" }).children(StepDots(h, dots))
  )

export const SessionShell = <M>(
  h: Html.H<M>,
  o: SessionShellOptions<M>,
  slots: SessionSlots<View.Content<M, never>>
) => {
  const { state } = o
  const view = sessionView(o)
  const starting = state._tag === "Starting"
  const inspector = view.inspector && slots.inspector !== undefined
  return stack(h.div.class("c-sess"), { gap: 3 })
    .attrs({ "data-layout": o.layout, "data-session": state._tag, "data-inspector": inspector ? "" : undefined })
    .children(
      SessionBar(h, view.bar),
      // The work and the panel beside it. The work keeps its place in the page whether the panel is open or not.
      h.div
        .class("c-sess-body")
        .children(
          stack(h.div.class("c-sess-main"), { gap: 3 }).children(
            view.band !== undefined && Band(h, view.band),
            view.replay !== undefined && ReplayBanner(h, view.replay),
            state._tag === "LeasedElsewhere" && LeaseNotice(h, state),
            view.stage === undefined
              ? slots.summary !== undefined &&
                  Box(h, { pad: 6, surface: "surface", line: true, radius: 3 })
                    .class("c-sess-summary")
                    .children(slots.summary)
              : Stage(
                  h,
                  view.stage,
                  starting ? Skeleton(h, { height: STAGE_HEIGHT }) : slots.scene,
                  Foot(h, view, starting, slots.change)
                ),
            view.takesAnswers && slots.choices !== undefined && h.div.class("c-sess-answer").children(slots.choices),
            view.answer !== undefined && Row(h, { justify: "center" }).children(AnswerBar(h, view.answer)),
            view.keys.length > 0 && KeyHints(h, { form: "inline", keys: view.keys, mac: o.mac }),
            Announce(h, { text: view.announcement })
          ),
          inspector && h.aside.class("c-sess-inspector").attr("aria-label", INSPECTOR_LABEL).children(slots.inspector)
        )
    )
}
