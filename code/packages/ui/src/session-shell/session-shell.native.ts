import type { Native } from "@effect/ui-native"
import { Announce, Band, Row, Skeleton, Span, stack, Stack } from "@tutor/design-system/native"
import { AnswerBar } from "../answer-bar/answer-bar.native.ts"
import { Caption } from "../caption/caption.native.ts"
import { Citation } from "../citation/citation.view.ts"
import { KeyHints } from "../key-hints/key-hints.native.ts"
import { LeaseNotice } from "../lease-notice/lease-notice.view.ts"
import { ReplayBanner } from "../replay-banner/replay-banner.view.ts"
import { SessionBar } from "../session-bar/session-bar.native.ts"
import { Stage } from "../stage/stage.native.ts"
import { TutorWaiting } from "../tutor-waiting/tutor-waiting.view.ts"
import {
  type SessionShellOptions,
  type SessionSlots,
  type SessionView,
  sessionView,
  STAGE_HEIGHT,
  STARTING
} from "./session-shell.logic.ts"
import { nativeKit } from "../kit/kit.native.ts"

const Foot = <M, R = never>(
  h: Native.Tags<M>,
  { captions, sources, waiting }: SessionView<M>,
  starting: boolean,
  change: Native.NoTextInput<M, R> | undefined
) =>
  Stack(h, { gap: 4 }).children(
    change,
    Stack(h, { gap: 2 }).children(
      starting && Span(h, { role: "small", tone: "quiet" }).children(STARTING),
      captions.map((caption, i) => Caption(h, caption).key(`caption-${i}`)),
      TutorWaiting(nativeKit(h), waiting)
    ),
    sources.length > 0 &&
      Row(h, { gap: 2, wrap: true }).children(sources.map((source) => Citation(nativeKit(h), source)))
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
      SessionBar(h, { ...view.bar, steps: view.dots }),
      view.band !== undefined && Band(h, view.band),
      view.replay !== undefined && ReplayBanner(nativeKit(h), view.replay),
      state._tag === "LeasedElsewhere" && LeaseNotice(nativeKit(h), state),
      view.stage === undefined
        ? slots.summary
        : Stage(
            h,
            view.stage,
            starting ? Skeleton(h, { height: STAGE_HEIGHT }) : slots.scene,
            Foot(h, view, starting, slots.change)
          ).style({ flexGrow: 1 }),
      slots.status,
      view.takesAnswers && slots.choices,
      view.answer !== undefined && AnswerBar(h, view.answer),
      view.keys.length > 0 && KeyHints(h, { form: "inline", keys: view.keys, mac: o.mac }),
      Announce(h, { key: "session", text: view.announcement })
    )
}
