/** The session page while there's a lesson on it. */
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { Shortcut } from "@tutor/design-system/options"
import { Row, Stack, Text } from "@tutor/design-system/web"
import type { SteerSignal } from "@tutor/domain/beat"
import type { AnswerBarOptions, CitationOptions } from "@tutor/ui/logic"
import type { SessionState, Steer } from "@tutor/ui/session-stage/logic"
import { ChoiceAnswer, ConfidencePicker, KeyHints, LevelChange, SessionShell } from "@tutor/ui/session-stage/web"
import { captionText } from "@tutor/ui/logic"
import { Citation, LiveDot } from "@tutor/ui/web"
import { isAnswer, selectionOf } from "./answer.ts"
import type { Board } from "./Board.ts"
import { Panel, SessionMessage as Message, type SessionModel } from "./definition.ts"
import { Inspector } from "./inspector.ts"
import { SceneView } from "./scene.ts"
import type { Showing } from "./showing.ts"
import { whyPanel } from "./why.ts"

type M = Message
type H = Html.H<M>
type Content = View.Content<M, never>

const stateOf = (model: SessionModel, { standing, wait }: Showing): SessionState<M> => {
  switch (standing) {
    case "Replaying":
      return { _tag: "Replaying", onReturn: Message.Returned() }
    case "Paused":
      return { _tag: "Paused", onResume: Message.PressedPlay() }
    case "AwaitingTutor":
      return {
        _tag: standing,
        wait,
        // Only our own tutor can be asked again from here.
        ...(model.teacher === "here" ? { action: { does: "retry" as const, onPress: Message.SentAgain() } } : {})
      }
    default:
      return { _tag: standing }
  }
}

/** The keys that do something right now, which is also the list the page shows. */
export const keysFor = (model: SessionModel, shown: Showing): ReadonlyArray<Shortcut<M>> => {
  const { count, index, revealed, standing, streaming } = shown
  const replaying = standing === "Replaying"
  const speaks = !streaming && (standing === "Playing" || standing === "Paused" || standing === "AwaitingAnswer")
  const play = revealed === undefined ? "Say it again" : model.paused ? "Go on" : "Pause"
  return [
    ...(speaks && !model.onControl ? [{ key: " ", label: play, onPress: Message.PressedPlay() }] : []),
    ...(index > 0 ? [{ key: "ArrowLeft", label: "Earlier beat", onPress: Message.Stepped({ by: -1 }) }] : []),
    ...(index < count - 1
      ? [{ key: "ArrowRight", label: "Later beat", onPress: Message.Stepped({ by: 1 }) }]
      : revealed === undefined
        ? []
        : [{ key: "ArrowRight", label: "Show all of it", onPress: Message.Stepped({ by: 1 }) }]),
    // An open menu or panel closes on the same key, and that comes first.
    ...(replaying && model.panel === null
      ? [{ key: "Escape", label: "Return to now", onPress: Message.Returned() }]
      : [])
  ]
}

/**
 * The line of key hints loses its only one while a control has the keyboard. Its room is kept, or the page would get
 * shorter as a button is pressed, and the button would move from under the pointer.
 */
const keptRoom = (h: H, model: SessionModel, shown: Showing): Content | false => {
  if (!model.wide || keysFor(model, shown).length > 0) return false
  const keys = keysFor({ ...model, onControl: false }, shown)
  return (
    keys.length > 0 &&
    h.div
      .attr("aria-hidden", "true")
      .style({ visibility: "hidden" })
      .children(KeyHints(h, { form: "inline", keys }))
  )
}

const placeholders = {
  Words: "Type your answer",
  Stage: "Press a part of it, or type your answer",
  Passage: "Press a passage, or type your answer",
  none: "Say something back"
}

const answerBar = (model: SessionModel, shown: Showing, board: Board | undefined): AnswerBarOptions<M> => {
  const { ask, scene } = shown.on.beat
  const selection = selectionOf(model.draft, shown.on, board)
  return {
    key: "answer",
    label: "Your answer",
    placeholder:
      placeholders[
        ask === undefined ? "none" : scene._tag === "Passage" ? "Passage" : ask._tag === "Stage" ? "Stage" : "Words"
      ],
    value: model.draft.text,
    selection: selection === undefined ? undefined : { text: selection, onClear: Message.ClearedPick() },
    // One message at a time: what's typed meanwhile waits for the tutor to finish.
    sending: model.sending || shown.streaming,
    error: model.error ?? undefined,
    onUpdate: (text) => Message.Typed({ text }),
    onSubmit: Message.PressedSend()
  }
}

/** The question's choices, and how sure the learner is once they have an answer. */
const choices = (h: H, model: SessionModel, { live, on, standing }: Showing): Content => {
  const { ask } = on.beat
  // Only a stored question has more to say about its choices.
  const asked = on.source?.ask?._tag === "Choice" ? on.source.ask.choices : undefined
  const { draft, error, sending } = model
  const sent =
    standing === "AwaitingTutor" && on.source !== undefined ? live.stage.pendingAnswer?.pickedChoice : undefined
  const value = sent ?? draft.choice
  const { sure } = draft
  return Stack(h, { gap: 4 }).children(
    ask?._tag === "Choice" &&
      ChoiceAnswer(h, {
        key: "choice",
        label: captionText({ says: ask.says }),
        hideLabel: true,
        form: asked?.some(({ detail }) => detail !== undefined) === true ? "list" : "onStage",
        choices: asked ?? ask.choices,
        state:
          value === null ? { _tag: "Idle" } : { _tag: sending || sent !== undefined ? "Submitted" : "Picked", value },
        onPick: (picked) => Message.PickedChoice({ block: null, value: picked }),
        onSubmit: Message.PressedSend()
      }),
    ask !== undefined &&
      !sending &&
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
  (on.source?.citations ?? []).map((citation, index) => ({
    ...citation,
    key: `source:${index}`,
    open: panel?._tag === "Source" && panel.index === index,
    onToggle: (open) => Message.Toggled({ panel: Panel.Source({ index }), open })
  }))

const levelChange = (h: H, { news }: SessionModel): Content =>
  LevelChange(h, {
    key: "level",
    state: news?.settled === true ? "settled" : "shown",
    news:
      news === null
        ? null
        : { skill: news.skill, from: news.from, to: news.to, change: news.to > news.from ? "raised" : "lowered" }
  })

export const LessonView = (
  h: H,
  model: SessionModel,
  shown: Showing,
  board: AsyncResult.AsyncResult<Board, unknown>
): Content => {
  const { agent, count, index, live, on, revealed, scene, standing } = shown
  const [source, ...more] = citations(model, shown)
  // Our own tutor answers a steer straight away, so there's nothing to say that it was heard.
  const steer = model.teacher === "here" || standing === "Replaying" ? null : live.stage.steer
  const drawn = Option.getOrUndefined(AsyncResult.value(board))
  return Stack(h, { gap: 4 })
    .attr("data-inspector", model.inspector ? "" : undefined)
    .on("focusin", () => Message.MovedFocus({ onControl: true }))
    .on("focusout", ({ within }) => (within ? undefined : Message.MovedFocus({ onControl: false })))
    .children(
      !model.reached && Row(h).children(LiveDot(h, { words: "Connecting", connecting: true })),
      SessionShell(
        h,
        {
          layout: model.wide ? "desktop" : "phone",
          state: stateOf(model, shown),
          agent,
          bar: {
            title: on.title,
            source,
            steer: shown.streaming
              ? undefined
              : {
                  key: "steer",
                  open: model.panel?._tag === "Steer",
                  onEmit: (event) =>
                    event._tag === "ToggledSteer"
                      ? Message.Toggled({ panel: Panel.Steer(), open: event.open })
                      : Message.Steered({ signal: steers[event.steer] })
                },
            panel: { open: model.inspector, onToggle: (open) => Message.ToggledInspector({ open }) }
          },
          label: scene.label,
          beat: on.beat,
          revealed,
          steps: { count, current: index, onStep: (step) => Message.WentTo({ index: step }) },
          answer: answerBar(model, shown, drawn),
          keys: keysFor(model, shown)
        },
        {
          scene: SceneView(h, model, shown, board),
          change: levelChange(h, model),
          choices: choices(h, model, shown),
          ...(model.inspector ? { inspector: Inspector(h, model, shown) } : {})
        }
      ),
      keptRoom(h, model, shown),
      // The open panel quotes these in full beside the stage, so they aren't listed twice.
      more.length > 0 &&
        Row(h, { gap: 3, wrap: true })
          .class("w-sess-more")
          .children(more.map((cited) => Citation(h, cited))),
      Text(h, { role: "small", tone: "quiet" })
        .attr("role", "status")
        .children(steer === null ? "" : steered[steer.signal]),
      model.notice !== null && Text(h).attr("role", "alert").children(model.notice),
      whyPanel(h, model, shown)
    )
}
