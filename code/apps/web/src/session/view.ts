/** The session page while there's a lesson on it. */
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { Shortcut } from "@tutor/design-system/options"
import { Row, Span, stack, Stack, Text } from "@tutor/design-system/web"
import {
  answerBarProps,
  choicesProps,
  citationsOf,
  levelNews,
  placeholderFor,
  shellState,
  steered,
  steerMenu
} from "@tutor/client/sessionView"
import { ChoiceAnswer, ConfidencePicker, LevelChange, SessionShell } from "@tutor/ui/session-stage/web"
import { selectionOf } from "./answer.ts"
import { isRunning } from "./hosted.ts"
import type { Board } from "./Board.ts"
import { SessionMessage as Message, type SessionModel } from "./definition.ts"
import { beatLines, Inspector } from "./inspector.ts"
import { barFor } from "./lobby.ts"
import { SceneView } from "./scene.ts"
import type { Showing } from "./showing.ts"
import { whyPanel } from "./why.ts"

type M = Message
type H = Html.H<M>
type Content = View.Content<M, never>

/** The keys that do something right now, which is also the list the page shows. */
export const keysFor = (model: SessionModel, shown: Showing): ReadonlyArray<Shortcut<M>> => {
  const { count, index, revealed, standing, streaming } = shown
  const replaying = standing === "Replaying"
  const speaks = !streaming && (standing === "Playing" || standing === "Paused" || standing === "AwaitingAnswer")
  const play = revealed === undefined ? "Say it again" : model.paused ? "Go on" : "Pause"
  return [
    ...(speaks && !model.onControl ? [{ key: " ", label: play, onPress: Message.PressedPlay() }] : []),
    ...(index > 0
      ? [
          {
            key: "ArrowLeft",
            label: "Earlier beat",
            onPress: Message.Stepped({ by: -1 })
          }
        ]
      : []),
    ...(index < count - 1
      ? [
          {
            key: "ArrowRight",
            label: "Later beat",
            onPress: Message.Stepped({ by: 1 })
          }
        ]
      : revealed === undefined
        ? []
        : [
            {
              key: "ArrowRight",
              label: "Show all of it",
              onPress: Message.Stepped({ by: 1 })
            }
          ]),
    // An open menu or panel closes on the same key, and that comes first.
    ...(replaying && model.panel === null
      ? [{ key: "Escape", label: "Return to now", onPress: Message.Returned() }]
      : [])
  ]
}

/** The question's choices, and how sure the learner is once they have an answer. */
const choices = (h: H, model: SessionModel, shown: Showing): Content => {
  const { choice, error, sure } = choicesProps(model, shown)
  return Stack(h, { gap: 4 }).children(
    choice !== undefined && ChoiceAnswer(h, choice),
    sure !== undefined && ConfidencePicker(h, sure),
    error !== null && Text(h).attr("role", "alert").children(error)
  )
}

/** What came of the last thing the learner did. `turn` is how our own tutor's is going. */
const status = (h: H, model: SessionModel, { live, standing }: Showing, turn: Content | undefined): Content => {
  // Our own tutor answers a steer straight away, so there's nothing to say that it was heard.
  const steer = model.teacher === "here" || standing === "Replaying" ? null : live.stage.steer
  return stack(h.div.class("w-news"), { gap: 2 }).children(
    Text(h, { role: "small", tone: "quiet" })
      .attr("role", "status")
      .children(steer === null ? "" : steered[steer.signal]),
    model.notice !== null && Text(h).attr("role", "alert").children(model.notice),
    turn
  )
}

export const LessonView = (
  h: H,
  model: SessionModel,
  shown: Showing,
  board: AsyncResult.AsyncResult<Board, unknown>,
  turn?: Content
): Content => {
  const { agent, count, index, live, on, revealed, scene, wait } = shown
  const here = model.teacher === "here"
  const drawn = Option.getOrUndefined(AsyncResult.value(board))
  return stack(h.div.class("w-lesson"), { gap: 3 })
    .on("focusin", () => Message.MovedFocus({ onControl: true }))
    .on("focusout", ({ within }) => (within ? undefined : Message.MovedFocus({ onControl: false })))
    .children(
      !model.reached && Row(h).children(Span(h, { role: "small", tone: "quiet" }).children("Connecting")),
      SessionShell(
        h,
        {
          layout: model.wide ? "desktop" : "phone",
          state: shellState(shown, {
            wait,
            // Only our own tutor can be asked again from here.
            ...(here ? { action: { does: "retry" as const, onPress: Message.SentAgain() } } : {})
          }),
          agent,
          bar: {
            ...barFor(model, live),
            // Before the first picture there's only the course to name, which the bar has under this.
            title: on.title === live.course.title ? "Lesson" : on.title,
            steer: shown.streaming ? undefined : steerMenu(model),
            panel: {
              open: model.inspector,
              onToggle: (open) => Message.ToggledInspector({ open })
            }
          },
          // The open panel quotes these in full beside the stage, so they aren't listed twice.
          sources: model.inspector && model.wide ? [] : citationsOf(model, shown),
          label: scene.label,
          beat: on.beat,
          revealed,
          steps: {
            count,
            current: index,
            names: beatLines(model, shown).map(({ title }) => title),
            onStep: (step) => Message.WentTo({ index: step })
          },
          answer: {
            ...answerBarProps(model, {
              key: "answer",
              placeholder: placeholderFor(on, "Press"),
              selection: selectionOf(model.draft, on, drawn),
              // One message at a time: what's typed meanwhile waits for the tutor to finish.
              sending: model.sending || shown.streaming
            }),
            // Only our own tutor's turn runs from here, so only that can be stopped.
            onStop: here && isRunning(model.hosted) ? Message.StoppedTurn() : undefined
          },
          keys: keysFor(model, shown)
        },
        {
          scene: SceneView(h, model, shown, board),
          change: LevelChange(h, levelNews(model)),
          status: status(h, model, shown, turn),
          choices: choices(h, model, shown),
          ...(model.inspector ? { inspector: Inspector(h, model, shown) } : {})
        }
      ),
      whyPanel(h, model, shown)
    )
}
