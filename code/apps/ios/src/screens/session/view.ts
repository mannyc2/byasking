/** The session while there's a lesson on the stage. */
import type { Native } from "@effect/ui-native"
import { isHere, toolWords } from "@tutor/client/hostedTurn"
import { partsOf } from "@tutor/client/sessionStage"
import {
  answerBarProps,
  choicesProps,
  citationsOf,
  closeWhy,
  evidenceIn,
  levelNews,
  NO_REASON,
  placeholderFor,
  shellState,
  steered,
  steerMenu
} from "@tutor/client/sessionView"
import { Pressable, Row, Span, Stack, Text } from "@tutor/design-system/native"
import { WhyPanel } from "@tutor/ui/native"
import { ChoiceAnswer, ConfidencePicker, LevelChange, SessionShell } from "@tutor/ui/session-stage/native"
import { DateTime } from "effect"
import { selectionOf } from "./answer.ts"
import { SessionMessage as Message, type SessionModel, type Turn } from "./model.ts"
import { SceneView } from "./scene.ts"
import type { Showing } from "./showing.ts"

type H = Native.H<Message>

/** An answer in the outbox, or no agent there any more: nobody is thinking about it. */
const waitOf = (model: SessionModel, { live }: Showing) => {
  const lost = model.held || (live.course.activeAgent === null && model.turn?.state !== "thinking")
  return lost ? "lost" : model.slow ? "slow" : "waiting"
}

/** The question's choices, and how sure the learner is once they have an answer. */
const choices = (h: H, model: SessionModel, shown: Showing) => {
  const { choice, error, sure } = choicesProps(model, shown)
  return Stack(h, { gap: 4 }).children(
    choice !== undefined && ChoiceAnswer(h, choice),
    // The hosted tutor reads words, so how sure they are goes unasked there.
    sure !== undefined && !isHere(shown.live.course.activeAgent) && ConfidencePicker(h, sure),
    error !== null && Text(h).props({ role: "alert" }).children(error)
  )
}

/** Why the tutor put something on the stage, from the part's own menu (decision 13). */
const whyPanel = (h: H, { now, panel }: SessionModel, { agent, on }: Showing) => {
  const id = panel?._tag === "Why" ? panel.part : undefined
  const part = partsOf(on.source.scene).find((each) => each.id === id)
  return WhyPanel(h, {
    key: "why",
    open: part !== undefined,
    onClose: closeWhy(id),
    content:
      part === undefined || now === null
        ? { _tag: "Loading" }
        : {
            _tag: "Ready",
            claim: part.why ?? NO_REASON,
            evidence: evidenceIn(on),
            made: { by: agent, at: DateTime.toUtc(on.source.createdAt), now }
          }
  })
}

/** The way out of the session, and whether the screen hears it live. The session goes on without it. */
export const TopBar = (h: H, connecting: boolean) =>
  Row(h, { gap: 3, justify: "between" }).children(
    Pressable(h, { label: "Close", icon: "close", emphasis: "bare", size: "small", onPress: Message.Closed() }),
    Span(h, { role: "small", tone: "quiet" }).children(connecting ? "Connecting" : "Live")
  )

/** What the hosted tutor has said back so far, what it's doing, and what went wrong if it stopped. */
export const TurnReply = (h: H, turn: Turn | null) => {
  if (turn === null) return false
  const doing = toolWords(turn.working)
  return Stack(h, { gap: 2 })
    .key(`turn-${turn.id}`)
    .props({ role: "summary", accessibilityLabel: "The tutor's reply", accessibilityLiveRegion: "polite" })
    .children(
      Text(h, { role: "small", tone: "quiet" }).children(`You said: ${turn.asked}`),
      turn.reply !== "" && Text(h).children(turn.reply),
      doing !== undefined && Text(h, { role: "small", tone: "quiet" }).children(doing),
      turn.error !== null && Text(h).props({ role: "alert" }).children(turn.error)
    )
}

export const LessonView = (h: H, model: SessionModel, shown: Showing) => {
  const { agent, count, index, live, on, revealed, scene, standing } = shown
  const { steer } = live.stage
  return Stack(h, { gap: 4 }).children(
    TopBar(h, !model.reached || !live.connected),
    SessionShell(
      h,
      {
        layout: "phone",
        state: shellState(shown, { wait: waitOf(model, shown) }),
        agent,
        bar: {
          title: on.title,
          course: live.course.title,
          steer: steerMenu(model)
        },
        sources: citationsOf(model, shown),
        label: scene.label,
        beat: on.beat,
        revealed,
        steps: { count, current: index, onStep: (step) => Message.WentTo({ index: step }) },
        answer: answerBarProps(model, {
          key: "answer",
          placeholder: placeholderFor(on, "Press"),
          selection: selectionOf(model.draft, shown),
          sending: model.sending || model.turn?.state === "thinking"
        })
      },
      { scene: SceneView(h, model, shown), change: LevelChange(h, levelNews(model)), choices: choices(h, model, shown) }
    ),
    TurnReply(h, model.turn),
    Text(h, { role: "small", tone: "quiet" })
      .props({ role: "summary" })
      .children(standing !== "Replaying" && steer !== null ? steered[steer.signal] : ""),
    model.notice !== null && Text(h).props({ role: "alert" }).children(model.notice),
    whyPanel(h, model, shown)
  )
}
