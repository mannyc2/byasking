/** The session while there's a lesson on the stage. */
import type { Native } from "@effect/ui-native"
import { Pressable, Row, Stack, Text } from "@tutor/design-system/native"
import type { SteerSignal } from "@tutor/domain/beat"
import type { AnswerBarOptions, CitationOptions } from "@tutor/ui/logic"
import { Citation, LiveDot, WhyPanel } from "@tutor/ui/native"
import type { SessionState, Steer } from "@tutor/ui/session-stage/logic"
import { ChoiceAnswer, ConfidencePicker, LevelChange, SessionShell } from "@tutor/ui/session-stage/native"
import { DateTime } from "effect"
import { isAnswer, selectionOf } from "./answer.ts"
import { partsOf } from "./beats.ts"
import { Panel, SessionMessage as Message, type SessionModel, type Turn } from "./model.ts"
import { SceneView } from "./scene.ts"
import { isHosted, type Showing } from "./showing.ts"

type M = Message
type H = Native.H<M>

const stateOf = (model: SessionModel, { live, standing }: Showing): SessionState<M> => {
  switch (standing) {
    case "Replaying":
      return { _tag: "Replaying", onReturn: Message.Returned() }
    case "Paused":
      return { _tag: "Paused", onResume: Message.PressedPlay() }
    case "AwaitingTutor": {
      // An answer in the outbox, or no agent there any more: nobody is thinking about it.
      const lost = model.held || (live.course.activeAgent === null && model.turn?.state !== "thinking")
      return { _tag: standing, wait: lost ? "lost" : model.slow ? "slow" : "waiting" }
    }
    default:
      return { _tag: standing }
  }
}

const placeholders = {
  Words: "Type your answer",
  Stage: "Press a part of it, or type your answer",
  Passage: "Press a passage, or type your answer",
  none: "Say something back"
}

const answerBar = (model: SessionModel, shown: Showing): AnswerBarOptions<M> => {
  const { ask, scene } = shown.on.source
  const selection = selectionOf(model.draft, shown)
  const kind = ask === null ? "none" : scene._tag === "Passage" ? "Passage" : ask._tag === "Stage" ? "Stage" : "Words"
  return {
    key: "answer",
    label: "Your answer",
    placeholder: placeholders[kind],
    value: model.draft.text,
    selection: selection === undefined ? undefined : { text: selection, onClear: Message.ClearedPick() },
    sending: model.sending || model.turn?.state === "thinking",
    error: model.error ?? undefined,
    onUpdate: (text) => Message.Typed({ text }),
    onSubmit: Message.PressedSend()
  }
}

/** The question's choices, and how sure the learner is once they have an answer. */
const choices = (h: H, model: SessionModel, { live, on, standing }: Showing) => {
  const { ask } = on.source
  const { draft, error, sending } = model
  const sent = standing === "AwaitingTutor" ? live.stage.pendingAnswer?.pickedChoice : undefined
  const value = sent ?? draft.choice
  const { sure } = draft
  // The hosted tutor reads words, so how sure they are goes unasked there.
  const asksSure = ask !== null && !sending && sure !== "skipped" && isAnswer(draft) && !isHosted(live.course)
  return Stack(h, { gap: 4 }).children(
    ask?._tag === "Choice" &&
      ChoiceAnswer(h, {
        key: "choice",
        label: ask.says.text,
        hideLabel: true,
        form: ask.choices.some(({ detail }) => detail !== undefined) ? "list" : "onStage",
        choices: ask.choices,
        state:
          value === null ? { _tag: "Idle" } : { _tag: sending || sent !== undefined ? "Submitted" : "Picked", value },
        onPick: (picked) => Message.PickedChoice({ block: null, value: picked }),
        onSubmit: Message.PressedSend()
      }),
    asksSure &&
      ConfidencePicker(h, {
        key: "sure",
        state: sure === "asking" ? { _tag: "Asking" } : { _tag: "Picked", confidence: sure },
        onPick: (confidence) => Message.PickedSure({ sure: confidence }),
        onSkip: Message.PickedSure({ sure: "skipped" })
      }),
    // With choices there's no answer bar to say it in.
    ask?._tag === "Choice" && error !== null && Text(h).props({ role: "alert" }).children(error)
  )
}

const steers: Record<Steer, SteerSignal> = { harder: "harder", easier: "easier", tell: "just_tell_me" }
const steered: Record<SteerSignal, string> = {
  harder: "You asked for something harder.",
  easier: "You asked for something easier.",
  just_tell_me: "You asked to just be told."
}

const citations = ({ panel }: SessionModel, { on }: Showing): ReadonlyArray<CitationOptions<M>> =>
  on.source.citations.map((citation, index) => ({
    ...citation,
    key: `source:${index}`,
    open: panel?._tag === "Source" && panel.index === index,
    onToggle: (open) => Message.Toggled({ panel: Panel.Source({ index }), open })
  }))

/** Why the tutor put something on the stage, from the part's own menu (decision 13). */
const whyPanel = (h: H, model: SessionModel, { agent, on }: Showing) => {
  const { now, panel } = model
  const id = panel?._tag === "Why" ? panel.part : undefined
  const part = partsOf(on.source.scene).find((each) => each.id === id)
  const { citations: sources, createdAt } = on.source
  return WhyPanel(h, {
    key: "why",
    open: part !== undefined,
    onClose: Message.Toggled({ panel: Panel.Why({ part: id ?? "" }), open: false }),
    content:
      part === undefined || now === null
        ? { _tag: "Loading" }
        : {
            _tag: "Ready",
            claim: part.why ?? "The tutor didn't give a reason.",
            evidence: sources.flatMap(({ passage, title }) =>
              passage === undefined ? [] : [{ quote: passage, from: title }]
            ),
            made: { by: agent, at: DateTime.toUtc(createdAt), now }
          }
  })
}

const levelChange = (h: H, { news }: SessionModel) =>
  LevelChange(h, {
    key: "level",
    state: news?.settled === true ? "settled" : "shown",
    news:
      news === null
        ? null
        : { skill: news.skill, from: news.from, to: news.to, change: news.to > news.from ? "raised" : "lowered" }
  })

/** The way out of the session, and whether the screen hears it live. The session goes on without it. */
export const TopBar = (h: H, connecting: boolean) =>
  Row(h, { gap: 3, justify: "between" }).children(
    Pressable(h, { label: "Close", icon: "close", emphasis: "bare", size: "small", onPress: Message.Closed() }),
    LiveDot(h, { words: connecting ? "Connecting" : "Live", connecting })
  )

/** What the hosted tutor has said back so far, and what went wrong if it stopped. */
export const TurnReply = (h: H, turn: Turn | null) =>
  turn !== null &&
  Stack(h, { gap: 2 })
    .key(`turn-${turn.id}`)
    .props({ role: "summary", accessibilityLabel: "The tutor's reply", accessibilityLiveRegion: "polite" })
    .children(
      Text(h, { role: "small", tone: "quiet" }).children(`You said: ${turn.asked}`),
      turn.reply !== "" && Text(h).children(turn.reply),
      turn.working !== null && Text(h, { role: "small", tone: "quiet" }).children(`Using ${turn.working}`),
      turn.error !== null && Text(h).props({ role: "alert" }).children(turn.error)
    )

export const LessonView = (h: H, model: SessionModel, shown: Showing) => {
  const { agent, count, index, live, on, revealed, scene, standing } = shown
  const [source, ...more] = citations(model, shown)
  const { steer } = live.stage
  return Stack(h, { gap: 4 }).children(
    TopBar(h, !model.reached || !live.connected),
    SessionShell(
      h,
      {
        layout: "phone",
        state: stateOf(model, shown),
        agent,
        bar: {
          title: on.source.title,
          source,
          steer: {
            key: "steer",
            open: model.panel?._tag === "Steer",
            onEmit: (event) =>
              event._tag === "ToggledSteer"
                ? Message.Toggled({ panel: Panel.Steer(), open: event.open })
                : Message.Steered({ signal: steers[event.steer] })
          }
        },
        label: scene.label,
        beat: on.beat,
        revealed,
        steps: { count, current: index, onStep: (step) => Message.WentTo({ index: step }) },
        answer: answerBar(model, shown)
      },
      { scene: SceneView(h, model, shown), change: levelChange(h, model), choices: choices(h, model, shown) }
    ),
    TurnReply(h, model.turn),
    more.length > 0 && Row(h, { gap: 3, wrap: true }).children(more.map((cited) => Citation(h, cited))),
    Text(h, { role: "small", tone: "quiet" })
      .props({ role: "summary" })
      .children(standing !== "Replaying" && steer !== null ? steered[steer.signal] : ""),
    model.notice !== null && Text(h).props({ role: "alert" }).children(model.notice),
    whyPanel(h, model, shown)
  )
}
