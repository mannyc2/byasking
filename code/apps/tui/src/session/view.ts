/** The session screen while there's a lesson on it. */
import type { OpenTui } from "@effect/ui-opentui"
import type { Shortcut } from "@tutor/design-system/options"
import { Pressable, Row, Shortcuts, Stack, Text } from "@tutor/design-system/tui"
import { toolWords } from "@tutor/client/hostedTurn"
import { pointedAt } from "@tutor/client/session"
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
import type { KeyHint, SteerMenuOptions } from "@tutor/ui/session-stage/logic"
import { ChoiceAnswer, ConfidencePicker, LevelChange, SessionShell, steerKeys } from "@tutor/ui/session-stage/tui"
import { STEP_KEYS, WhyPanel } from "@tutor/ui/tui"
import type { DateTime } from "effect"
import { BACK, HELP } from "../keys.ts"
import { SessionMessage as Message, type SessionModel } from "./definition.ts"
import { SceneView } from "./scene.ts"
import { Sources, sourcesKey } from "./sources.ts"
import type { Showing } from "./showing.ts"
import { chosen, isGoing } from "./talk.ts"
import { ANSWER } from "./update.ts"

type M = Message
type H = OpenTui.H<M>

/** With no agent there any more, nobody is thinking about it. */
const waitOf = ({ slow }: SessionModel, { live, turn }: Showing) =>
  turn === undefined && live.course.activeAgent === null ? "lost" : slow ? "slow" : "waiting"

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

/** The question's choices, and how sure the learner is once they have an answer. */
const Choices = (h: H, model: SessionModel, shown: Showing) => {
  const { choice, error, sure } = choicesProps(model, shown, shown.turn?.state === "going")
  return Stack(h, { gap: 4 }).children(
    choice !== undefined && ChoiceAnswer(h, { ...choice, label: "Your answer" }),
    sure !== undefined && ConfidencePicker(h, sure),
    error !== null && Text(h).attr("role", "alert").children(error)
  )
}

/** Why the tutor put something on the stage, from the part's own menu or from its guess (decision 13). */
const Why = (h: H, { panel }: SessionModel, { agent, on }: Showing, now: DateTime.Zoned) => {
  const id = panel?._tag === "Why" ? panel.part : undefined
  const part = partsOf(on.beat.scene).find((each) => each.id === id)
  return WhyPanel(h, {
    key: "why",
    open: id !== undefined,
    onClose: closeWhy(id),
    content: {
      _tag: "Ready",
      claim: part?.why ?? NO_REASON,
      evidence: evidenceIn(on),
      made: { by: agent, at: on.at ?? now, now }
    }
  })
}

const News = (h: H, model: SessionModel, { turn }: Showing) => {
  const doing = toolWords(turn?.state === "going" ? turn.tool : null)
  return Stack(h, { gap: 3 }).children(
    LevelChange(h, levelNews(model)),
    doing !== undefined && Text(h, { tone: "quiet" }).children(doing)
  )
}

interface LessonProps {
  readonly now: DateTime.Zoned
  readonly still: boolean
}

export const LessonView = (h: H, model: SessionModel, shown: Showing, { now, still }: LessonProps) => {
  const sources = { cited: shown.on.source?.citations[0]?.title ?? null, near: shown.on.title }
  const { agent, count, index, live, on, revealed, says, scene, standing, turn } = shown
  const { steer } = live.stage
  const keys = keysFor(model, shown, still)
  const steering = steerMenu(model)
  // A pick with a choice in it is named by the choice.
  const selection = model.draft.picked === null ? undefined : chosen(model.draft, on)
  return Stack(h, { gap: 3 })
    .style({ flexGrow: 1, flexShrink: 1 })
    .children(
      Shortcuts(h, "keys", keys),
      !model.reached && Row(h).children(Text(h, { tone: "quiet" }).children("Connecting")),
      SessionShell(
        h,
        {
          layout: "desktop",
          state: shellState(shown, { wait: waitOf(model, shown) }),
          agent,
          bar: {
            title: on.title,
            steer: steering
          },
          sources: citationsOf(model, shown),
          label: scene.label,
          beat: says,
          revealed,
          steps: { count, current: index, onStep: (step) => Message.WentTo({ index: step }) },
          answer: answerBarProps(model, {
            key: ANSWER,
            placeholder: turn?.beat === null ? "Say something back" : placeholderFor(on, "Pick"),
            selection: selection ?? pointedAt(model.draft, on),
            sending: model.sending || isGoing(model)
          }),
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
      standing !== "Replaying" &&
        steer !== null &&
        Text(h, { tone: "quiet" }).attr("role", "status").children(steered[steer.signal]),
      model.notice !== null && Text(h).attr("role", "alert").children(model.notice),
      Why(h, model, shown, now),
      Sources(h, model, live.course.courseId, sources)
    )
}
