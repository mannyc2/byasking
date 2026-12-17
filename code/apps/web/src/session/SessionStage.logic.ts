/**
 * The session screen's logic, with no host. The stage shows one beat: the
 * live one, or an earlier one picked from the step dots. The tutor's
 * captions come out at reading pace (250 words a minute), and the parts of
 * the picture appear on the words the beat's cues name. The learner
 * answers on the stage or in the box under it, and the answer joins the
 * picture as their own node once the store has it.
 */
import { checkAnswer, wordsOf, stepAt, type Beat, type Item } from "@tutor/domain"
import { Effect, Result, Schema, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, Head, Subscription, UiSchema } from "effect/ui"
import { SessionFeed, type SessionView } from "./SessionFeed.ts"
import { SessionLive } from "./SessionLive.ts"
import { SessionPicture } from "./SessionPicture.ts"
import { pictureOf, type PictureInput } from "./picture.ts"

/** 250 words a minute. */
export const WORD_MS = 240
/** The most parts of the picture one answer can press. */
export const MAX_PICKS = 3

export const SessionMessage = UiSchema.TaggedEnum({
  Ticked: { beatId: Schema.String },
  RequestedStep: { index: Schema.Int },
  ReturnedToLive: {},
  UpdatedDraft: { value: Schema.String },
  PickedNode: { id: Schema.String },
  PickedOption: { id: Schema.String },
  RequestedSend: {},
  SucceededSend: { beatId: Schema.String },
  FailedSend: { message: Schema.String },
  OpenedMenu: { id: Schema.String },
  ClosedMenu: {},
  PickedAction: { id: Schema.String, action: Schema.String },
  ClosedWhy: {},
  RequestedChange: { id: Schema.String },
  ChoseReading: { id: Schema.String, text: Schema.String },
  CancelledChange: {}
})
export type SessionMessage = typeof SessionMessage.Type

/** Sends the learner's answer to the beat showing. A fresh event id per press makes a retried request safe. */
export class SendAnswer extends Command.Service<SendAnswer>()("tutor/web/SendAnswer", {
  args: {
    courseId: Schema.String,
    beatId: Schema.String,
    text: Schema.NullOr(Schema.String),
    picked: Schema.Array(Schema.String)
  },
  success: SessionMessage
}) {
  static readonly layer = this.toLayer(Effect.gen(function*() {
    const feed = yield* SessionFeed
    return (args) =>
      feed.answer({ ...args, eventId: crypto.randomUUID() }).pipe(
        Effect.match({
          onSuccess: () => SessionMessage.SucceededSend({ beatId: args.beatId }),
          onFailure: ({ message }) => SessionMessage.FailedSend({ message })
        })
      )
  }))
}

const Clock = Schema.Struct({ beatId: Schema.NullOr(Schema.String), caption: Schema.Int, words: Schema.Int })

export const SessionModel = Schema.Struct({
  /** The beat replayed from the step dots, or null for the live one. */
  replay: Schema.NullOr(Schema.Int),
  /** How far the stage beat's captions have come out. */
  clock: Clock,
  /** Live beats whose captions have played once, so they don't play again. */
  played: Schema.Array(Schema.String),
  draft: Schema.String,
  /** Parts of the picture or the option pressed, for one beat. */
  picked: Schema.Struct({ beatId: Schema.NullOr(Schema.String), ids: Schema.Array(Schema.String) }),
  sending: Schema.Boolean,
  /** The beat whose answer was just taken, until the feed shows it. */
  sent: Schema.NullOr(Schema.String),
  error: Schema.NullOr(Schema.String),
  menu: Schema.NullOr(Schema.String),
  why: Schema.NullOr(Schema.String),
  changing: Schema.NullOr(Schema.String)
})
export type SessionModel = typeof SessionModel.Type

export type ShownBeat = SessionView["beats"][number]

// ---- What the stage shows, from the feed and the Model. Pure, so the
// ---- view and the tests read the same answers.

export const viewOf = (result: AsyncResult.AsyncResult<SessionView, unknown>): SessionView | null =>
  AsyncResult.isSuccess(result) ? result.value : null

export type SessionState =
  | "no-session"
  | "waiting-for-tutor"
  | "answering"
  | "tutor-thinking"
  | "ended"

/** Where the session stands, for the line over the stage. */
export const sessionState = (view: SessionView, model: SessionModel): SessionState => {
  if (view.session === null) return "no-session"
  if (view.session.ended) return "ended"
  const live = view.beats.at(-1)
  if (live === undefined) return "waiting-for-tutor"
  return live.answer === null && model.sent !== live.beatId ? "answering" : "tutor-thinking"
}

export const stageIndex = (view: SessionView, model: SessionModel): number =>
  model.replay !== null && model.replay < view.beats.length - 1 ? model.replay : view.beats.length - 1

export const stageBeat = (view: SessionView, model: SessionModel): ShownBeat | null =>
  view.beats[stageIndex(view, model)] ?? null

export const isReplay = (view: SessionView, model: SessionModel): boolean =>
  stageIndex(view, model) < view.beats.length - 1

/** The learner can answer: the live beat is on the stage and waits for them. */
export const canAnswer = (view: SessionView, model: SessionModel): boolean =>
  sessionState(view, model) === "answering" && !isReplay(view, model) && !model.sending

export interface Reveal {
  /** The caption coming out now. */
  readonly caption: number
  /** How many of its words are out. */
  readonly words: number
  readonly done: boolean
}

const finished = (beat: Beat): Reveal => {
  const last = beat.captions.length - 1
  return { caption: last, words: wordsOf(beat.captions[last] ?? "").length, done: true }
}

export const revealOf = (view: SessionView, model: SessionModel, shown: ShownBeat): Reveal => {
  if (!isReplay(view, model) && model.played.includes(shown.beatId)) return finished(shown.beat)
  if (model.clock.beatId !== shown.beatId) return { caption: 0, words: 0, done: false }
  const last = shown.beat.captions.length - 1
  const done = model.clock.caption >= last &&
    model.clock.words >= wordsOf(shown.beat.captions[last] ?? "").length
  return { caption: model.clock.caption, words: model.clock.words, done }
}

/** The stage's step: every part shows once the captions are out. */
export const stepOf = (beat: Beat, reveal: Reveal): number =>
  reveal.done ? Number.POSITIVE_INFINITY : stepAt(beat.cues, reveal.caption, reveal.words)

/** What the picture shows now: the stage beat's parts at the stage's step, with the answer once it's in. */
export const stagePicture = (view: SessionView | null, model: SessionModel): PictureInput | undefined => {
  const shown = view === null ? null : stageBeat(view, model)
  if (view === null || shown === null) return undefined
  return pictureOf(shown, stepOf(shown.beat, revealOf(view, model, shown)))
}

export const visibleNodes = (beat: Beat, step: number): ReadonlyArray<Item> =>
  beat.scene.nodes.filter((n) => (n.step ?? 0) <= step)

/** What the learner has pressed for this beat. */
export const pickedFor = (model: SessionModel, beatId: string): ReadonlyArray<string> =>
  model.picked.beatId === beatId ? model.picked.ids : []

const itemOf = (beat: Beat, id: string): Item | undefined =>
  (beat.ask._tag === "choice" ? [...beat.scene.nodes, ...beat.ask.options] : beat.scene.nodes).find((i) => i.id === id)

/** The tutor's reason for the item whose "why" is open. */
export const whyText = (beat: Beat, id: string | null): string | null =>
  id === null ? null : itemOf(beat, id)?.why ?? null

// ---- The component's logic.

const SessionStageDef = Component.define({
  name: "SessionStage",
  props: Schema.Struct({ courseId: Schema.String }),
  model: SessionModel,
  message: SessionMessage,
  queries: {
    session: { query: SessionLive, args: ({ props }) => ({ courseId: props.courseId }) },
    // Drawn again only when a part appears or the answer comes in; the last drawing shows meanwhile.
    picture: { query: SessionPicture, args: ({ model, queries }) => stagePicture(viewOf(queries.session), model) }
  }
})

export const initialModel: SessionModel = {
  replay: null,
  clock: { beatId: null, caption: 0, words: 0 },
  played: [],
  draft: "",
  picked: { beatId: null, ids: [] },
  sending: false,
  sent: null,
  error: null,
  menu: null,
  why: null,
  changing: null
}

const stageWithout = { menu: null, why: null, changing: null, clock: initialModel.clock } as const

export const SessionStageLogic = SessionStageDef.logic({
  init: () => initialModel,
  update: {
    Ticked: ($, { beatId }) => {
      const view = viewOf($.queries.session)
      const shown = view === null ? null : stageBeat(view, $.model)
      if (view === null || shown === null || shown.beatId !== beatId) return $.model
      const reveal = revealOf(view, $.model, shown)
      if (reveal.done) {
        return isReplay(view, $.model) || $.model.played.includes(beatId)
          ? $.model
          : $.evolve({ played: (p) => [...p, beatId] })
      }
      const length = wordsOf(shown.beat.captions[reveal.caption] ?? "").length
      const clock = reveal.words < length
        ? { beatId, caption: reveal.caption, words: reveal.words + 1 }
        // A beat's breath between captions: the next one starts with no word out.
        : { beatId, caption: reveal.caption + 1, words: 0 }
      return $.evolve({ clock })
    },
    RequestedStep: ($, { index }) => {
      const view = viewOf($.queries.session)
      if (view === null || index < 0 || index >= view.beats.length) return $.model
      const live = index === view.beats.length - 1
      const beatId = view.beats[index]!.beatId
      // Pressing a dot plays that beat again, the live one too.
      return $.evolve({
        ...stageWithout,
        replay: live ? null : index,
        played: (p) => p.filter((id) => id !== beatId),
        error: null
      })
    },
    ReturnedToLive: ($) => $.evolve({ ...stageWithout, replay: null, error: null }),
    UpdatedDraft: ($, { value }) => $.evolve({ draft: value, error: null }),
    PickedNode: ($, { id }) => {
      const view = viewOf($.queries.session)
      const shown = view === null ? null : stageBeat(view, $.model)
      if (view === null || shown === null || !canAnswer(view, $.model) || shown.beat.ask._tag !== "stage") return $.model
      const ids = pickedFor($.model, shown.beatId)
      if (ids.includes(id)) return $.evolve({ picked: { beatId: shown.beatId, ids: ids.filter((x) => x !== id) }, error: null })
      if (ids.length >= MAX_PICKS) return $.evolve({ error: "Press up to three parts of the picture" })
      return $.evolve({ picked: { beatId: shown.beatId, ids: [...ids, id] }, error: null })
    },
    PickedOption: ($, { id }) => {
      const view = viewOf($.queries.session)
      const shown = view === null ? null : stageBeat(view, $.model)
      if (view === null || shown === null || !canAnswer(view, $.model) || shown.beat.ask._tag !== "choice") return $.model
      return $.evolve({ picked: { beatId: shown.beatId, ids: [id] }, error: null })
    },
    RequestedSend: ($) => {
      const view = viewOf($.queries.session)
      const shown = view === null ? null : stageBeat(view, $.model)
      if (view === null || shown === null || !canAnswer(view, $.model)) return $.model
      const draft = $.model.draft.trim()
      const answer = { text: draft === "" ? null : draft, picked: pickedFor($.model, shown.beatId) }
      const checked = checkAnswer(shown.beat, answer)
      if (Result.isFailure(checked)) return $.evolve({ error: checked.failure })
      return $.evolve({ sending: true, error: null }).run(
        SendAnswer.make({ courseId: $.props.courseId, beatId: shown.beatId, text: checked.success.text, picked: checked.success.picked })
      )
    },
    SucceededSend: ($, { beatId }) =>
      $.evolve({ sending: false, sent: beatId, draft: "", picked: { beatId: null, ids: [] }, changing: null }),
    FailedSend: ($, { message }) => $.evolve({ sending: false, error: message }),
    OpenedMenu: ($, { id }) => $.evolve({ menu: id }),
    ClosedMenu: ($) => $.evolve({ menu: null }),
    PickedAction: ($, { id, action }) =>
      action === "why" ? $.evolve({ menu: null, why: id }) : $.evolve({ menu: null }),
    ClosedWhy: ($) => $.evolve({ why: null }),
    RequestedChange: ($, { id }) => $.evolve({ changing: id }),
    ChoseReading: ($, { text }) => {
      const view = viewOf($.queries.session)
      if (view === null || !canAnswer(view, $.model)) return $.evolve({ changing: null })
      return $.evolve({ changing: null, draft: `I meant: ${text}`, error: null })
    },
    CancelledChange: ($) => $.evolve({ changing: null })
  },
  // The text clock runs while the stage's captions are still coming out.
  subscriptions: ({ model, queries }) => {
    const view = viewOf(queries.session)
    const shown = view === null ? null : stageBeat(view, model)
    return [
      view !== null && shown !== null && !revealOf(view, model, shown).done &&
      Subscription.make(
        "clock",
        shown.beatId,
        () => Stream.tick(`${WORD_MS} millis`).pipe(Stream.map(() => SessionMessage.Ticked({ beatId: shown.beatId })))
      )
    ]
  },
  head: ({ queries }) => {
    const view = viewOf(queries.session)
    return [Head.title(view === null ? "Session" : view.title)]
  }
})
