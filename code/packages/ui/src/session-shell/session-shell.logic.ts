import type { BandOptions } from "@tutor/design-system/options"
import type { Agent } from "@tutor/domain"
import type { AnswerBarOptions } from "../answer-bar/answer-bar.logic.ts"
import { type CaptionOptions, captionText } from "../caption/caption.logic.ts"
import type { CitationOptions } from "../citation/citation.logic.ts"
import type { KeyHint } from "../key-hints/key-hints.logic.ts"
import { type LeaseHolder, leaseWords } from "../lease-notice/lease-notice.logic.ts"
import type { ReplayBannerOptions } from "../replay-banner/replay-banner.logic.ts"
import type { SessionBarOptions } from "../session-bar/session-bar.logic.ts"
import type { StageOptions, StageState } from "../stage/stage.logic.ts"
import type { StepDotsOptions } from "../step-dots/step-dots.logic.ts"
import type { TutorWaitingOptions } from "../tutor-waiting/tutor-waiting.logic.ts"
import type { Beat } from "./beat.logic.ts"
import { beatCaptions } from "./cues.logic.ts"

/** Where the session is, and what the learner can do about it there. */
export type SessionState<M> =
  | { readonly _tag: "Starting" }
  /** The tutor's words are coming out. */
  | { readonly _tag: "Playing" }
  | { readonly _tag: "AwaitingAnswer" }
  | ({ readonly _tag: "AwaitingTutor" } & {
      readonly wait: NonNullable<TutorWaitingOptions<M>["wait"]>
      readonly action?: TutorWaitingOptions<M>["action"]
    })
  /** An earlier beat is on the stage. `steps.current` says which. */
  | { readonly _tag: "Replaying"; readonly onReturn: M }
  | { readonly _tag: "Paused"; readonly onResume: M }
  | { readonly _tag: "Ended" }
  | {
      readonly _tag: "LeasedElsewhere"
      readonly holder: LeaseHolder
      readonly onWatch: M
      readonly onTakeOver: M
    }
  | { readonly _tag: "Offline"; readonly onRetry?: M | undefined }

/**
 * - `desktop`: the stage takes the height there is, with the keys that work under the sheet.
 * - `phone`: the same, without the keys.
 * - `inline`: a small frame inside a chat, with a link to the whole page.
 */
export type SessionLayout = "desktop" | "phone" | "inline"

/** The session's page. The scene on the stage is a slot, since the page knows what can be pressed on it. */
export interface SessionShellOptions<M> {
  readonly layout: SessionLayout
  readonly state: SessionState<M>
  /** Who teaches. */
  readonly agent: Agent
  /** The shell adds the beats to it from `steps`. */
  readonly bar: Omit<SessionBarOptions<M>, "steps">
  /** What the beat quotes. Each opens under the words it backs. */
  readonly sources?: ReadonlyArray<CitationOptions<M>> | undefined
  /** What's on the stage: "Meno's argument". */
  readonly label: string
  /** The beat on the stage. `null` before the first. */
  readonly beat: Pick<Beat, "says" | "ask"> | null
  /** How many words the text clock has let out. Only while playing or paused. */
  readonly revealed?: number | undefined
  readonly steps: Pick<StepDotsOptions<M>, "count" | "current" | "names" | "onStep">
  readonly answer: AnswerBarOptions<M>
  readonly keys?: ReadonlyArray<KeyHint>
  readonly mac?: boolean | undefined
}

/** What goes in the shell. Each is what the surface draws. */
export interface SessionSlots<Content> {
  readonly scene: Content
  /** A `LevelChange`, over the captions. */
  readonly change?: Content
  /** What came of the last thing the learner did, over the answer: a note that it was heard, or why it wasn't. */
  readonly status?: Content
  /** A `ChoiceAnswer` or a `ConfidencePicker`, over the answer bar. */
  readonly choices?: Content
  /** The `SessionSummary`, which takes the stage's place once the session has ended. */
  readonly summary?: Content
  /** What the panel beside the stage holds, while `bar.panel` has it open. Only a wide window shows it. */
  readonly inspector?: Content
}

/** What the stage allows in each state. Give the scene the same. */
export const sessionStage = ({ _tag }: SessionState<unknown>): StageState => {
  switch (_tag) {
    case "Playing":
    case "Paused":
      return "focusing"
    case "AwaitingAnswer":
      return "answering"
    case "Replaying":
      return "replaying"
    case "LeasedElsewhere":
      return "held"
    default:
      return "resting"
  }
}

const band = <M>(state: SessionState<M>): BandOptions<M> | undefined => {
  switch (state._tag) {
    case "Paused":
      return {
        text: "Paused",
        action: { label: "Resume", emphasis: "bare", onPress: state.onResume }
      }
    case "Offline":
      return {
        text: "You're offline. The session goes on once you're back.",
        ...(state.onRetry === undefined
          ? {}
          : {
              action: {
                label: "Try again",
                emphasis: "bare",
                onPress: state.onRetry
              }
            })
      }
    default:
      return undefined
  }
}

export const STARTING = "Starting the session"

/** What the panel beside the stage is called, for screen readers. */
export const INSPECTOR_LABEL = "Beats and sources"

/** The space held for the first scene. */
export const STAGE_HEIGHT = 200

/** What a screen reader hears. A beat is read whole once, so it stays the same while its words come out. */
const announcement = <M>({ beat, state }: SessionShellOptions<M>): string => {
  switch (state._tag) {
    case "Starting":
      return STARTING
    case "Ended":
      return "The session has ended"
    case "LeasedElsewhere": {
      const { body, title } = leaseWords(state.holder)
      return `${title}. ${body}`
    }
    // It says so itself.
    case "AwaitingTutor":
      return ""
    default:
      return beat === null ? "" : beatCaptions(beat).map(captionText).join(" ")
  }
}

export interface SessionView<M> {
  readonly bar: Omit<SessionBarOptions<M>, "steps">
  readonly band: BandOptions<M> | undefined
  readonly replay: ReplayBannerOptions<M> | undefined
  /** `undefined` once the summary takes its place. */
  readonly stage: StageOptions | undefined
  readonly captions: ReadonlyArray<CaptionOptions>
  /** Under the captions they back, so gone with them. */
  readonly sources: ReadonlyArray<CitationOptions<M>>
  readonly waiting: TutorWaitingOptions<M>
  readonly dots: StepDotsOptions<M> | undefined
  /** The learner can answer here, so the choices show too. */
  readonly takesAnswers: boolean
  /** Choices are the answer when the question has them, so then there's nothing to type. */
  readonly answer: AnswerBarOptions<M> | undefined
  readonly keys: ReadonlyArray<KeyHint>
  /** The keys have a line of their own, kept while none of them works, so nothing moves as they come and go. */
  readonly keyLine: boolean
  readonly announcement: string
  /** The panel beside the stage is open. */
  readonly inspector: boolean
}

/** What a state leaves room for, which every part of the screen follows. */
const roomIn = <M>({ layout, state: { _tag } }: SessionShellOptions<M>) => {
  const ended = _tag === "Ended"
  const teaching = !ended && _tag !== "Starting" && _tag !== "LeasedElsewhere"
  const desktop = layout === "desktop"
  return {
    ended,
    teaching,
    desktop,
    takesAnswers: teaching && _tag !== "Replaying",
    // Only a desktop window has room beside the stage, and once the session is over there's no stage to be beside.
    besideStage: desktop && !ended,
    // With no beat yet, or none any more, there's nothing to caption.
    captioned: !ended && _tag !== "Starting" && _tag !== "AwaitingTutor"
  }
}
type Room = ReturnType<typeof roomIn>

const barOf = <M>({ bar, layout }: SessionShellOptions<M>, room: Room): SessionView<M>["bar"] => {
  const { fullscreenHref, onEnd, panel, steer, ...about } = bar
  return {
    ...about,
    steer: room.takesAnswers ? steer : undefined,
    // In a chat the conversation goes on around it, so ending it is said there.
    ...(layout === "inline" ? { fullscreenHref } : { onEnd: room.ended ? undefined : onEnd }),
    ...(room.besideStage && panel !== undefined ? { panel } : {})
  }
}

const captionsOf = <M>({ beat, revealed, state: { _tag } }: SessionShellOptions<M>, room: Room) =>
  beat === null || !room.captioned
    ? []
    : beatCaptions(beat, {
        earlier: _tag === "Replaying",
        // Only these two can stop in the middle of a sentence.
        revealed: _tag === "Playing" || _tag === "Paused" ? revealed : undefined
      })

const replayOf = <M>({ state, steps: { count, current } }: SessionShellOptions<M>): SessionView<M>["replay"] =>
  state._tag === "Replaying" ? { current, count, onReturn: state.onReturn } : undefined

const waitingOf = <M>({ agent, state }: SessionShellOptions<M>): TutorWaitingOptions<M> =>
  state._tag === "AwaitingTutor" ? { agent, wait: state.wait, action: state.action } : { agent, wait: null }

/** Which parts each state shows. */
export const sessionView = <M>(o: SessionShellOptions<M>): SessionView<M> => {
  const { beat, state, steps } = o
  const room = roomIn(o)
  const captions = captionsOf(o, room)
  const keyed = room.desktop && room.teaching
  return {
    bar: barOf(o, room),
    inspector: room.besideStage && o.bar.panel?.open === true,
    band: band(state),
    replay: replayOf(o),
    stage: room.ended
      ? undefined
      : { label: o.label, state: sessionStage(state), size: room.desktop ? "full" : "compact" },
    captions,
    sources: captions.length === 0 ? [] : (o.sources ?? []),
    waiting: waitingOf(o),
    dots: room.teaching && steps.count > 1 ? { ...steps, label: "Steps of this scene" } : undefined,
    takesAnswers: room.takesAnswers,
    answer: room.takesAnswers && beat?.ask?._tag !== "Choice" ? o.answer : undefined,
    keys: keyed ? (o.keys ?? []) : [],
    keyLine: keyed && o.keys !== undefined,
    announcement: announcement(o)
  }
}
