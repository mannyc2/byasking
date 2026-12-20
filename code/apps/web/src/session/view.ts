/** The session page while there's a lesson on it. */
import type { AsyncResult } from "effect/reactivity"
import { DateTime } from "effect"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { Shortcut } from "@tutor/design-system/options"
import { Row, Stack, Text } from "@tutor/design-system/web"
import type { SteerSignal } from "@tutor/domain/beat"
import type { AnswerBarOptions, CitationOptions } from "@tutor/ui/logic"
import type { SessionState, Steer } from "@tutor/ui/session-stage/logic"
import { ChoiceAnswer, ConfidencePicker, LevelChange, SessionShell } from "@tutor/ui/session-stage/web"
import { Citation, LiveDot, WhyPanel } from "@tutor/ui/web"
import { nameOf, partsOf } from "./beats.ts"
import type { Board } from "./Board.ts"
import { Panel, SessionMessage as Message, type SessionModel } from "./definition.ts"
import { SceneView } from "./scene.ts"
import type { Showing } from "./showing.ts"
import { isAnswer } from "./update.ts"

type M = Message
type H = Html.H<M>
type Content = View.Content<M, never>

const stateOf = (model: SessionModel, { live, standing }: Showing): SessionState<M> => {
  switch (standing) {
    case "Replaying":
      return { _tag: "Replaying", onReturn: Message.Returned() }
    case "Paused":
      return { _tag: "Paused", onResume: Message.PressedPlay() }
    case "AwaitingTutor":
      // With no agent there any more, nobody is thinking about it.
      return { _tag: standing, wait: live.course.activeAgent === null ? "lost" : model.slow ? "slow" : "waiting" }
    default:
      return { _tag: standing }
  }
}

/** The keys that do something right now, which is also the list the page shows. */
export const keysFor = (model: SessionModel, shown: Showing): ReadonlyArray<Shortcut<M>> => {
  const { count, index, revealed, standing } = shown
  const replaying = standing === "Replaying"
  const speaks = standing === "Playing" || standing === "Paused" || standing === "AwaitingAnswer"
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

const selectionOf = ({ draft }: SessionModel, { on }: Showing): string | undefined => {
  const { choice, picked, span } = draft
  if (span !== null) return span.startRef === span.endRef ? span.startRef : `${span.startRef} to ${span.endRef}`
  if (picked === null) return undefined
  const { scene } = on.source
  const blocks = scene._tag === "ArtifactBlocks" ? scene.blocks : []
  const block = blocks.find(({ id }) => id === picked)
  const label = block?._tag === "Choice" ? block.choices.find(({ value }) => value === choice)?.label : undefined
  return label ?? nameOf(on, picked)
}

const placeholders = {
  Words: "Type your answer",
  Stage: "Press a part of it, or type your answer",
  Passage: "Press a passage, or type your answer",
  none: "Say something back"
}

const answerBar = (model: SessionModel, shown: Showing): AnswerBarOptions<M> => {
  const { ask, scene } = shown.on.source
  const selection = selectionOf(model, shown)
  return {
    key: "answer",
    label: "Your answer",
    placeholder:
      placeholders[
        ask === null ? "none" : scene._tag === "Passage" ? "Passage" : ask._tag === "Stage" ? "Stage" : "Words"
      ],
    value: model.draft.text,
    selection: selection === undefined ? undefined : { text: selection, onClear: Message.ClearedPick() },
    sending: model.sending,
    error: model.error ?? undefined,
    onUpdate: (text) => Message.Typed({ text }),
    onSubmit: Message.PressedSend()
  }
}

/** The question's choices, and how sure the learner is once they have an answer. */
const choices = (h: H, model: SessionModel, { live, on, standing }: Showing): Content => {
  const { ask } = on.source
  const { draft, error, sending } = model
  const sent = standing === "AwaitingTutor" ? live.stage.pendingAnswer?.pickedChoice : undefined
  const value = sent ?? draft.choice
  const { sure } = draft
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
    ask !== null &&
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
  on.source.citations.map((citation, index) => ({
    ...citation,
    key: `source:${index}`,
    open: panel?._tag === "Source" && panel.index === index,
    onToggle: (open) => Message.Toggled({ panel: Panel.Source({ index }), open })
  }))

/** Why the tutor put something on the stage, from the part's own menu (decision 13). */
const whyPanel = (h: H, model: SessionModel, { agent, on }: Showing): Content => {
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
  const { steer } = live.stage
  return Stack(h, { gap: 4 })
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
          answer: answerBar(model, shown),
          keys: keysFor(model, shown)
        },
        {
          scene: SceneView(h, model, shown, board),
          change: levelChange(h, model),
          choices: choices(h, model, shown)
        }
      ),
      more.length > 0 && Row(h, { gap: 3, wrap: true }).children(more.map((cited) => Citation(h, cited))),
      Text(h, { role: "small", tone: "quiet" })
        .attr("role", "status")
        .children(standing !== "Replaying" && steer !== null ? steered[steer.signal] : ""),
      model.notice !== null && Text(h).attr("role", "alert").children(model.notice),
      whyPanel(h, model, shown)
    )
}
