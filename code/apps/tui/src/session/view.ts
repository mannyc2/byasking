/** The session screen while there's a lesson on it. */
import type { OpenTui } from "@effect/ui-opentui"
import type { Shortcut } from "@tutor/design-system/options"
import { Pressable, Row, Shortcuts, Stack, Text } from "@tutor/design-system/tui"
import type { SteerSignal } from "@tutor/domain/beat"
import type { AnswerBarOptions, CitationOptions } from "@tutor/ui/logic"
import type { KeyHint, SessionState, Steer, SteerMenuOptions } from "@tutor/ui/session-stage/logic"
import { ChoiceAnswer, ConfidencePicker, LevelChange, SessionShell, steerKeys } from "@tutor/ui/session-stage/tui"
import { Citation, LiveDot, STEP_KEYS, WhyPanel } from "@tutor/ui/tui"
import type { DateTime } from "effect"
import { BACK, HELP } from "../keys.ts"
import { Panel, SessionMessage as Message, type SessionModel } from "./definition.ts"
import { SceneView } from "./scene.ts"
import { Sources, sourcesKey } from "./sources.ts"
import type { Showing } from "./showing.ts"
import { chosen, isGoing, pointedAt, toolWords } from "./talk.ts"
import { ANSWER, isAnswer } from "./update.ts"

type M = Message
type H = OpenTui.H<M>

const stateOf = (model: SessionModel, { live, standing, turn }: Showing): SessionState<M> => {
  switch (standing) {
    case "Replaying":
      return { _tag: "Replaying", onReturn: Message.Returned() }
    case "Paused":
      return { _tag: "Paused", onResume: Message.PressedPlay() }
    case "AwaitingTutor": {
      // With no agent there any more, nobody is thinking about it.
      const lost = turn === undefined && live.course.activeAgent === null
      return { _tag: standing, wait: lost ? "lost" : model.slow ? "slow" : "waiting" }
    }
    default:
      return { _tag: standing }
  }
}

/** The keys that do something right now. The screen binds them, and lists them along its foot. */
const keysFor = (model: SessionModel, shown: Showing, still: boolean): ReadonlyArray<Shortcut<M>> => {
  const { on, revealed, scene, standing, turn } = shown
  const speaks =
    turn === undefined && (standing === "Playing" || standing === "Paused" || standing === "AwaitingAnswer")
  const play = revealed === undefined ? "Say it again" : model.paused ? "Go on" : "Pause"
  const replaying = standing === "Replaying"
  return [
    ...(!replaying && on.beat.ask?._tag !== "Choice"
      ? [{ key: "a", label: "Answer", onPress: Message.PressedAnswer() }]
      : []),
    ...(speaks && !(still && revealed === undefined)
      ? [{ key: "p", label: play, onPress: Message.PressedPlay() }]
      : []),
    ...(revealed === undefined ? [] : [{ key: "f", label: "Show all of it", onPress: Message.ShowedAll() }]),
    ...(scene._tag === "Diagram" && scene.nodes.length > 0
      ? [{ key: "o", label: "In words", onPress: Message.ToggledOutline({ open: !model.outline }) }]
      : []),
    sourcesKey(model),
    // An open menu or panel closes on the same key, and that comes first.
    ...(replaying && model.panel === null
      ? [{ key: "Escape", label: "Return to now", onPress: Message.Returned() }]
      : [])
  ]
}

/** The step dots, the steer menu and the app bind these themselves, so they're only listed. */
const otherHints = ({ count, index, standing }: Showing, steer: SteerMenuOptions<M>): ReadonlyArray<KeyHint> => [
  ...(index > 0 ? [{ key: STEP_KEYS.back, label: "Earlier" }] : []),
  ...(index < count - 1 ? [{ key: STEP_KEYS.on, label: "Later" }] : []),
  ...(standing === "Replaying" ? [] : [...steerKeys(steer), BACK]),
  HELP
]

const placeholderFor = ({ on, turn }: Showing): string => {
  const { ask, scene } = on.beat
  if (ask === undefined || turn?.beat === null) return "Say something back"
  if (scene._tag === "Passage") return "Pick a passage, or type your answer"
  return ask._tag === "Stage" ? "Pick a part of it, or type your answer" : "Type your answer"
}

const answerBar = (model: SessionModel, shown: Showing): AnswerBarOptions<M> => {
  const { draft } = model
  const selection = draft.picked === null ? undefined : chosen(draft, shown.on)
  const words = selection ?? pointedAt(draft, shown.on)
  return {
    key: ANSWER,
    label: "Your answer",
    placeholder: placeholderFor(shown),
    value: draft.text,
    selection: words === undefined ? undefined : { text: words, onClear: Message.ClearedPick() },
    sending: model.sending || isGoing(model),
    error: model.error ?? undefined,
    onUpdate: (text) => Message.Typed({ text }),
    onSubmit: Message.PressedSend()
  }
}

/** The question's choices, and how sure the learner is once they have an answer. */
const Choices = (h: H, model: SessionModel, { live, on, standing, turn }: Showing) => {
  const { ask } = on.beat
  const choices = on.choices ?? (ask?._tag === "Choice" ? ask.choices : [])
  const { draft, error, sending } = model
  const going = turn?.state === "going"
  const sent = standing === "AwaitingTutor" && turn === undefined ? live.stage.pendingAnswer?.pickedChoice : undefined
  const value = sent ?? draft.choice
  const { sure } = draft
  return Stack(h, { gap: 4 }).children(
    ask?._tag === "Choice" &&
      ChoiceAnswer(h, {
        key: "choice",
        label: "Your answer",
        hideLabel: true,
        form: on.choices?.some(({ detail }) => detail !== undefined) === true ? "list" : "onStage",
        choices,
        state:
          value === null ? { _tag: "Idle" } : { _tag: sending || sent !== undefined ? "Submitted" : "Picked", value },
        onPick: (picked) => Message.PickedChoice({ block: null, value: picked }),
        onSubmit: Message.PressedSend()
      }),
    ask !== undefined &&
      !sending &&
      !going &&
      sure !== "skipped" &&
      isAnswer(draft) &&
      ConfidencePicker(h, {
        key: "sure",
        state: sure === "asking" ? { _tag: "Asking" } : { _tag: "Picked", confidence: sure },
        onPick: (confidence) => Message.PickedSure({ sure: confidence }),
        onSkip: Message.PickedSure({ sure: "skipped" })
      }),
    // With choices there's no answer bar to say it in.
    ask?._tag === "Choice" && error !== null && Text(h).attr("role", "alert").children(error)
  )
}

const steers: Record<Steer, SteerSignal> = { harder: "harder", easier: "easier", tell: "just_tell_me" }
const steered: Record<SteerSignal, string> = {
  harder: "You asked for something harder.",
  easier: "You asked for something easier.",
  just_tell_me: "You asked to just be told."
}

const citations = ({ panel }: SessionModel, { on }: Showing): ReadonlyArray<CitationOptions<M>> =>
  on.citations.map((citation, index) => ({
    ...citation,
    key: `source:${index}`,
    open: panel?._tag === "Source" && panel.index === index,
    onToggle: (open) => Message.Toggled({ panel: Panel.Source({ index }), open })
  }))

/** Why the tutor put something on the stage, from the part's own menu or from its guess (decision 13). */
const Why = (h: H, { panel }: SessionModel, { agent, on }: Showing, now: DateTime.Zoned) => {
  const id = panel?._tag === "Why" ? panel.part : undefined
  const part = on.parts.find((each) => each.id === id)
  return WhyPanel(h, {
    key: "why",
    open: id !== undefined,
    onClose: Message.Toggled({ panel: Panel.Why({ part: id ?? "" }), open: false }),
    content: {
      _tag: "Ready",
      claim: part?.why ?? "The tutor didn't give a reason.",
      evidence: on.citations.flatMap(({ passage, title }) =>
        passage === undefined ? [] : [{ quote: passage, from: title }]
      ),
      made: { by: agent, at: on.at ?? now, now }
    }
  })
}

const News = (h: H, { news }: SessionModel, { turn }: Showing) => {
  const doing = toolWords(turn?.state === "going" ? turn.tool : null)
  return Stack(h, { gap: 3 }).children(
    LevelChange(h, {
      key: "level",
      state: news?.settled === true ? "settled" : "shown",
      news:
        news === null
          ? null
          : { skill: news.skill, from: news.from, to: news.to, change: news.to > news.from ? "raised" : "lowered" }
    }),
    doing !== undefined && LiveDot(h, { words: doing, connecting: true })
  )
}

interface LessonProps {
  readonly now: DateTime.Zoned
  readonly still: boolean
}

export const LessonView = (h: H, model: SessionModel, shown: Showing, { now, still }: LessonProps) => {
  const sources = { cited: shown.on.citations[0]?.title ?? null, near: shown.on.title }
  const { agent, count, index, live, on, revealed, says, scene, standing, turn } = shown
  const [source, ...more] = citations(model, shown)
  const { steer } = live.stage
  const keys = keysFor(model, shown, still)
  const steering: SteerMenuOptions<M> = {
    key: "steer",
    open: model.panel?._tag === "Steer",
    onEmit: (event) =>
      event._tag === "ToggledSteer"
        ? Message.Toggled({ panel: Panel.Steer(), open: event.open })
        : Message.Steered({ signal: steers[event.steer] })
  }
  return Stack(h, { gap: 3 })
    .style({ flexGrow: 1, flexShrink: 1 })
    .children(
      Shortcuts(h, "keys", keys),
      !model.reached && Row(h).children(LiveDot(h, { words: "Connecting", connecting: true })),
      SessionShell(
        h,
        {
          layout: "desktop",
          state: stateOf(model, shown),
          agent,
          bar: {
            title: on.title,
            source,
            steer: steering
          },
          label: scene.label,
          beat: says,
          revealed,
          steps: { count, current: index, onStep: (step) => Message.WentTo({ index: step }) },
          answer: answerBar(model, shown),
          keys: [...keys, ...otherHints(shown, steering)]
        },
        {
          scene: SceneView(h, model, shown, now),
          change: News(h, model, shown),
          choices: Choices(h, model, shown)
        }
      ).key("shell"),
      turn?.state === "failed" &&
        Row(h).children(Pressable(h, { label: "Send it again", onPress: Message.PressedAgain() })),
      more.length > 0 && Stack(h).children(more.map((cited) => Citation(h, cited))),
      standing !== "Replaying" &&
        steer !== null &&
        Text(h, { tone: "quiet" }).attr("role", "status").children(steered[steer.signal]),
      model.notice !== null && Text(h).attr("role", "alert").children(model.notice),
      Why(h, model, shown, now),
      Sources(h, model, live.course.courseId, sources)
    )
}
