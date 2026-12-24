import type { OpenTui } from "@effect/ui-opentui"
import { Announce, Band, Scroll, Skeleton, Stack, Text } from "@tutor/design-system/tui"
import { AnswerBar } from "../answer-bar/answer-bar.tui.ts"
import { Caption } from "../caption/caption.tui.ts"
import { Citation } from "../citation/citation.view.ts"
import { KeyHints } from "../key-hints/key-hints.tui.ts"
import { LeaseNotice } from "../lease-notice/lease-notice.tui.ts"
import { ReplayBanner } from "../replay-banner/replay-banner.view.ts"
import { SessionBar } from "../session-bar/session-bar.tui.ts"
import { Stage } from "../stage/stage.tui.ts"
import { StepDots } from "../step-dots/step-dots.tui.ts"
import { TutorWaiting } from "../tutor-waiting/tutor-waiting.view.ts"
import {
  type SessionShellOptions,
  type SessionSlots,
  type SessionView,
  sessionView,
  STAGE_HEIGHT,
  STARTING
} from "./session-shell.logic.ts"
import { tuiKit } from "../kit/kit.tui.ts"

const Foot = <M, R = never>(
  h: OpenTui.Tags<M>,
  { captions, dots, sources, waiting }: SessionView<M>,
  starting: boolean,
  change: OpenTui.NoTextInput<M, R> | undefined
) =>
  Stack(h, { gap: 3 }).children(
    change,
    starting && Text(h, { tone: "quiet" }).children(STARTING),
    captions.length > 0 && Stack(h).children(captions.map((caption, i) => Caption(h, caption).key(`caption-${i}`))),
    TutorWaiting(tuiKit(h), waiting),
    sources.map((source) => Citation(tuiKit(h), source)),
    dots !== undefined && StepDots(h, dots)
  )

/** The stage takes the height that's left and scrolls inside it, so the tutor's words and the answer never move off. */
export const SessionShell = <M, R = never>(
  h: OpenTui.Tags<M>,
  o: SessionShellOptions<M>,
  slots: SessionSlots<OpenTui.NoTextInput<M, R>>
) => {
  const { state } = o
  const view = sessionView(o)
  const starting = state._tag === "Starting"
  return Stack(h, { gap: 3 })
    .style({ flexGrow: 1, flexShrink: 1 })
    .children(
      SessionBar(h, view.bar),
      view.band !== undefined && Band(h, view.band),
      view.replay !== undefined && ReplayBanner(tuiKit(h), view.replay),
      state._tag === "LeasedElsewhere" && LeaseNotice(h, state),
      view.stage === undefined
        ? Scroll(h, { label: "Session summary" }).key("summary").children(slots.summary)
        : Stage(
            h,
            { ...view.stage, fill: true },
            starting ? Skeleton(h, { height: STAGE_HEIGHT }) : slots.scene,
            Foot(h, view, starting, slots.change)
          ).key("stage"),
      slots.status !== undefined && h.box.key("status").style({ flexShrink: 0 }).children(slots.status),
      view.takesAnswers && h.box.key("choices").style({ flexShrink: 0 }).children(slots.choices),
      view.answer !== undefined && AnswerBar(h, view.answer),
      view.keys.length > 0 && KeyHints(h, { form: "inline", keys: view.keys }),
      Announce(h, { text: view.announcement })
    )
}
