import type { Native } from "@effect/ui-native"
import { Announce, Band, Row, Skeleton, stack, Stack } from "@tutor/design-system/native"
import { keyed } from "../stage/keyed.native.ts"
import { LiveDot } from "../agent-activity/agent-activity.native.ts"
import { AnswerBar } from "../answer-bar/answer-bar.native.ts"
import { Caption } from "../caption/caption.native.ts"
import { KeyHints } from "../key-hints/key-hints.native.ts"
import { LeaseNotice } from "../lease-notice/lease-notice.native.ts"
import { ReplayBanner } from "../replay-banner/replay-banner.native.ts"
import { SessionBar } from "../session-bar/session-bar.native.ts"
import { Stage } from "../stage/stage.native.ts"
import { StepDots } from "../step-dots/step-dots.native.ts"
import { TutorWaiting } from "../tutor-waiting/tutor-waiting.native.ts"
import {
  type SessionShellOptions,
  type SessionSlots,
  type SessionView,
  sessionView,
  STAGE_HEIGHT,
  STARTING
} from "./session-shell.logic.ts"

const Foot = <M, R = never>(
  h: Native.Tags<M>,
  { captions, dots, waiting }: SessionView<M>,
  starting: boolean,
  change: Native.NoTextInput<M, R> | undefined
) =>
  Stack(h, { gap: 4 }).children(
    change,
    Stack(h, { gap: 2 }).children(
      starting && Row(h, { justify: "center" }).children(LiveDot(h, { words: STARTING, connecting: true })),
      captions.map((caption, i) => Caption(h, caption).key(`caption-${i}`)),
      TutorWaiting(h, waiting)
    ),
    dots !== undefined && StepDots(h, dots)
  )

export const SessionShell = <M, R = never>(
  h: Native.Tags<M>,
  o: SessionShellOptions<M>,
  slots: SessionSlots<Native.NoTextInput<M, R>>
) => {
  const { state } = o
  const view = sessionView(o)
  const starting = state._tag === "Starting"
  return stack(h.view, { gap: 4 })
    .style({ flexGrow: 1 })
    .children(
      SessionBar(h, view.bar),
      view.band !== undefined && Band(h, view.band),
      view.replay !== undefined && ReplayBanner(h, view.replay),
      state._tag === "LeasedElsewhere" && LeaseNotice(h, state),
      view.stage === undefined
        ? slots.summary
        : Stage(
            h,
            view.stage,
            starting ? Skeleton(h, { height: STAGE_HEIGHT }) : slots.scene,
            Foot(h, view, starting, slots.change)
          ).style({ flexGrow: 1 }),
      view.takesAnswers && slots.choices,
      view.answer !== undefined && AnswerBar(h, view.answer),
      view.keys.length > 0 && KeyHints(h, { form: "inline", keys: view.keys, mac: o.mac }),
      keyed("session", Announce(h, { text: view.announcement }))
    )
}
