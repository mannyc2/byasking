/**
 * The session screen in the browser: the session stage's logic drawn with
 * the design system. There is no chat panel. The tutor's words are captions
 * on the stage, the learner answers on the picture or in the box under it,
 * and the step dots replay earlier beats.
 */
import {
  AskBar,
  Caption,
  Guess,
  Item,
  ItemActions,
  Node,
  Pressable,
  Row,
  Scene,
  SceneBar,
  SceneBody,
  ScreenReaderOnly,
  Span,
  Stack,
  StepDots,
  Text,
  Word,
  grid,
  row,
  stack,
  wordState,
  type Signal
} from "@tutor/design-system"
import type { Beat, Item as BeatItem } from "@tutor/domain"
import { wordsOf } from "@tutor/domain"
import { Cause, Layer } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Component } from "effect/ui"
import { Html } from "effect/ui/html"
import { Responsive } from "@effect-diagram/board/ui"
import { SessionFeed, type SessionView } from "./SessionFeed.ts"
import { SessionLive } from "./SessionLive.ts"
import { type PictureForms, SessionPicture } from "./SessionPicture.ts"
import {
  canAnswer,
  isReplay,
  pickedFor,
  revealOf,
  type Reveal,
  SendAnswer,
  SessionMessage,
  type SessionModel,
  SessionStageLogic,
  sessionState,
  type ShownBeat,
  stageBeat,
  stageIndex,
  stepOf,
  visibleNodes,
  whyText
} from "./SessionStage.logic.ts"

type H = Html.H<SessionMessage>
type PictureResult = AsyncResult.AsyncResult<PictureForms, unknown>

/** The one action every item offers for now. "Not what I meant" and Remove wait for own nodes. */
const actions = [{ value: "why", label: "Why the tutor thinks this" }]

const placeholder = (beat: Beat): string => {
  switch (beat.ask._tag) {
    case "stage":
      return "Press a part of the picture, or type your answer"
    case "choice":
      return "Pick an option, or add a few words"
    case "text":
      return "Type your answer"
  }
}

const stateLine: Record<ReturnType<typeof sessionState>, string | null> = {
  "no-session": "No session yet. When your agent starts one for this course, it shows here.",
  "waiting-for-tutor": "The tutor is getting the first step ready.",
  answering: null,
  "tutor-thinking": "The tutor has your answer.",
  ended: "This session has ended."
}

/** Decision 22: a 6 px ink dot that pulses while the page is following the session. */
const LiveDot = (h: H, connecting: boolean) =>
  row(h.span.class("t-live"), { gap: 2 }).attr("data-connecting", connecting ? "" : undefined).children(
    h.span.class("t-live-dot").attr("aria-hidden", "true"),
    Span(h, { role: "small", tone: "muted" }).children(connecting ? "Connecting" : "Live")
  )

interface Stage {
  readonly shown: ShownBeat
  readonly reveal: Reveal
  readonly step: number
  readonly answering: boolean
  readonly replay: boolean
  readonly picked: ReadonlyArray<string>
}

const node = (h: H, model: SessionModel, stage: Stage, item: BeatItem) => {
  const { shown, answering } = stage
  const pressable = answering && shown.beat.ask._tag === "stage"
  const picked = stage.picked.includes(item.id) || (shown.answer?.picked.includes(item.id) ?? false)
  const why = model.why === item.id ? whyText(shown.beat, item.id) : null
  return Stack(h, { gap: 0 }).key(item.id).children(
    Item(h, { open: model.menu === item.id }).children(
      Node(h, {
        signal: item.signal as Signal | undefined,
        ...(pressable ? { onPress: SessionMessage.PickedNode({ id: item.id }), selected: picked } : { selected: picked })
      }).children(item.text),
      ItemActions(h, {
        key: item.id,
        label: `Actions for ${item.text}`,
        open: model.menu === item.id,
        actions,
        onOpen: SessionMessage.OpenedMenu({ id: item.id }),
        onClose: SessionMessage.ClosedMenu(),
        onPick: (action) => SessionMessage.PickedAction({ id: item.id, action })
      })
    ),
    item.guess !== undefined && (
      model.changing === item.id && answering
        ? Row(h, { gap: 2, wrap: true }).class("t-session-choices").children(
          item.guess.alternatives.map((alt) =>
            Pressable(h, { size: "small", emphasis: "plain", onPress: SessionMessage.ChoseReading({ id: item.id, text: alt }) })
              .key(alt).children(alt)
          ),
          Pressable(h, { size: "small", emphasis: "bare", onPress: SessionMessage.CancelledChange() }).children("Keep it")
        )
        : answering
        ? Guess(h, { text: item.guess.stated, onChange: SessionMessage.RequestedChange({ id: item.id }) })
        : Text(h, { role: "small", tone: "quiet" }).class("p-guess").children(item.guess.stated)
    ),
    why !== null && Row(h, { gap: 2, align: "start" }).class("t-session-note").children(
      Text(h, { role: "small", tone: "quiet" }).class("p-grow").children(`Why: ${why}`),
      Pressable(h, { size: "small", emphasis: "bare", onPress: SessionMessage.ClosedWhy() }).children("Close")
    )
  )
}

/**
 * The picture, drawn by effect-diagram: premises joined to what follows, the learner's answer dashed. Every form
 * of the drawing is in the page and container queries pick one, so it fits the stage at any width. The parts sit
 * under it as buttons, so pressing one, opening its menu or questioning its reading works by keyboard too.
 */
const Picture = (h: H, model: SessionModel, stage: Stage, picture: PictureResult) => {
  const parts = visibleNodes(stage.shown.beat, stage.step)
  return stack(h.div.class("t-session-map"), { gap: 4 }).children(
    h.div.class("t-session-picture").children(
      AsyncResult.match(picture, {
        onInitial: () => h.div.class("t-session-drawing").attr("aria-busy", "true"),
        onFailure: () => Text(h, { role: "small", tone: "muted" }).children("The picture couldn't be drawn. Its parts are below."),
        onSuccess: ({ value }) => Responsive(h, value, { label: "The tutor's picture", scheme: "auto" })
      })
    ),
    parts.length > 0 && grid(h.ul.class("t-session-parts").attr("aria-label", "Parts of the picture"), {
      gap: 3,
      cols: (Math.min(Math.max(parts.length, 2), 4)) as 2 | 3 | 4
    }).children(parts.map((n) => h.li.key(n.id).children(node(h, model, stage, n))))
  )
}

const Captions = (h: H, stage: Stage) => {
  const { beat } = stage.shown
  const { reveal } = stage
  const said = beat.captions.slice(0, reveal.caption + 1)
  return h.div.class("t-session-captions").children(
    // What a screen reader hears: each caption once, whole, as it starts.
    ScreenReaderOnly(h).attr("aria-live", "polite").children(
      said.map((c, i) => h.span.key(`sr-${i}`).children(`${c} `)),
      reveal.done ? beat.ask.prompt : null
    ),
    stack(h.div.attr("aria-hidden", "true"), { gap: 2 }).children(
      said.map((caption, i) =>
        Caption(h).key(`c-${i}`).children(
          i < reveal.caption || reveal.done
            ? caption
            : wordsOf(caption).flatMap((w, j) => [Word(h, wordState(j, reveal.words)).key(`w-${j}`).children(w), " "])
        )
      ),
      reveal.done && Caption(h, { ask: true }).children(beat.ask.prompt)
    )
  )
}

const Options = (h: H, stage: Stage) => {
  const { ask } = stage.shown.beat
  if (ask._tag !== "choice" || !stage.reveal.done) return null
  const chosen = stage.shown.answer?.picked ?? stage.picked
  return Row(h, { gap: 2, wrap: true, justify: "center" }).attr("role", "group").attr("aria-label", "Options").children(
    ask.options.map((o) =>
      Pressable(h, {
        emphasis: "plain",
        pressed: chosen.includes(o.id),
        disabled: !stage.answering,
        ...(stage.answering ? { onPress: SessionMessage.PickedOption({ id: o.id }) } : {})
      }).key(o.id).children(o.text)
    )
  )
}

const StageView = (h: H, view: SessionView, model: SessionModel, shown: ShownBeat, picture: PictureResult) => {
  const reveal = revealOf(view, model, shown)
  const stage: Stage = {
    shown,
    reveal,
    step: stepOf(shown.beat, reveal),
    answering: canAnswer(view, model),
    replay: isReplay(view, model),
    picked: pickedFor(model, shown.beatId)
  }
  const index = stageIndex(view, model)
  const count = view.beats.length
  return Stack(h, { gap: 4 }).children(
    Scene(h, { label: "The tutor's picture", focusing: shown.beat.scene.nodes.some((n) => n.signal !== undefined) })
      .class("t-session-stage").children(
        SceneBar(h).children(
          stage.replay
            ? Row(h, { gap: 3 }).children(
              Span(h, { role: "small", tone: "muted" }).children(`Replaying step ${index + 1}`),
              Pressable(h, { size: "small", emphasis: "bare", onPress: SessionMessage.ReturnedToLive() }).children("Back to now")
            )
            : null
        ),
        SceneBody(h).children(Picture(h, model, stage, picture)),
        Captions(h, stage),
        Options(h, stage),
        row(h.div.class("t-session-steps"), { gap: 4, justify: "center" }).children(
          Span(h, { role: "small", tone: "muted", numeric: true }).class("t-session-count").children(`Step ${index + 1} of ${count}`),
          StepDots(h, {
            count,
            current: index,
            label: "Steps of this session",
            onStep: (i) => SessionMessage.RequestedStep({ index: i })
          }),
          h.span.class("t-session-count").attr("aria-hidden", "true")
        )
      ),
    model.error !== null && Text(h, { role: "small" }).attr("role", "alert").children(model.error),
    stage.answering && Row(h, { justify: "center" }).children(
      AskBar(h, {
        label: "Your answer",
        value: model.draft,
        placeholder: placeholder(shown.beat),
        onUpdate: (value) => SessionMessage.UpdatedDraft({ value }),
        onSubmit: SessionMessage.RequestedSend()
      })
    ),
    model.sending && Text(h, { role: "small", tone: "muted" }).attr("role", "status").children("Sending your answer.")
  )
}

const failureText = (error: unknown): string => {
  const status = typeof error === "object" && error !== null && "status" in error ? (error as { status: unknown }).status : 0
  if (status === 401) return "Sign in to see your session."
  if (status === 404) return "This course isn't in your account."
  return "The tutor couldn't be reached. Try again in a minute."
}

export const SessionStageNoDeps = Html.component(SessionStageLogic).make({
  view: (h, model) =>
    stack(h.main.class("t-session"), { gap: 4 }).children(
      AsyncResult.match(h.queries.session, {
        onInitial: () =>
          Stack(h, { gap: 4 }).children(
            row(h.header.class("t-session-top"), { gap: 3 }).children(
              Text(h).class("p-grow").children(Span(h, { role: "label" }).children("Session")),
              LiveDot(h, true)
            ),
            Text(h, { tone: "muted" }).children("Loading your session.")
          ),
        onFailure: ({ cause }) =>
          Text(h).attr("role", "alert").children(failureText(Cause.squash(cause))),
        onSuccess: ({ value: view, waiting }) => {
          const shown = stageBeat(view, model)
          const line = stateLine[sessionState(view, model)]
          return Stack(h, { gap: 4 }).children(
            row(h.header.class("t-session-top"), { gap: 3 }).children(
              Text(h).class("p-grow").children(Span(h, { role: "label" }).children(view.title)),
              view.session !== null && !view.session.ended && LiveDot(h, waiting)
            ),
            line !== null && Text(h, { role: "small", tone: "muted" }).attr("role", "status").children(line),
            shown !== null && StageView(h, view, model, shown, h.queries.picture)
          )
        }
      })
    )
})

/** The session screen with its live feed and answer sending. Only `HttpClient` is left for the entry module. */
export const SessionStage = SessionStageNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(SessionLive.layer, SendAnswer.layer, SessionPicture.layer).pipe(Layer.provide(SessionFeed.layerHttp))
  )
)
