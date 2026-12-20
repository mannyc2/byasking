/**
 * How the clock moves, with no clock in it. Everything on the stage follows from the position, so a seek and a slow
 * playthrough to the same moment show the same thing. The service and the narration bar both move through this.
 */
import type { BeatCue, PlaybackPace, StageClockState, StageTimeline } from "./schema.ts"

export interface ClockOptions {
  readonly pace?: PlaybackPace
  readonly muted?: boolean
  readonly reducedMotion?: boolean
}

type Move = (state: StageClockState) => StageClockState

export interface StageMachine {
  readonly start: (options?: ClockOptions) => StageClockState
  readonly play: Move
  readonly pause: Move
  readonly seek: (ms: number) => Move
  /** To the moment a word is said. One past either end goes to the nearest. */
  readonly seekToWord: (wordIndex: number) => Move
  /** Time went by, and this is where it got to. Only a playing clock moves. */
  readonly tick: (ms: number) => Move
  readonly setPace: (pace: PlaybackPace) => Move
  readonly setMuted: (muted: boolean) => Move
  readonly setReducedMotion: (reducedMotion: boolean) => Move
  /** A clock from other times for the same words, at the word it had got to: a voice that came while text was playing. */
  readonly takeOver: Move
  /** To the next caption or cue, and back to the one before. */
  readonly stepForward: Move
  readonly stepBackward: Move
  /** The next moment something happens, or the end. */
  readonly nextMs: (positionMs: number) => number
}

/** While it plays, going back this soon after a cue goes to the one before it, and not to the same one again. */
const GRACE_MS = 400

/** How many of these, in order, are at or before a moment. */
const countUntil = (times: ReadonlyArray<number>, ms: number): number => {
  let low = 0
  let high = times.length
  while (low < high) {
    const middle = (low + high) >> 1
    if ((times[middle] ?? 0) <= ms) low = middle + 1
    else high = middle
  }
  return low
}

/**
 * `voiced` says a voice is there to be heard. With less motion asked for, words don't arrive one by one: each caption
 * is there whole, with everything that comes with it. And with nothing to hear either, playing goes straight to the end.
 */
export const stageMachine = (timeline: StageTimeline, { voiced = false }: { readonly voiced?: boolean } = {}) => {
  const { cues, durationMs, words } = timeline
  const starts = words.map(({ startMs }) => startMs)
  const captions = words.flatMap(({ captionIndex, startMs }, i) =>
    captionIndex === words[i - 1]?.captionIndex ? [] : [startMs]
  )
  const stops = [...new Set([0, ...captions, ...cues.flatMap((cue) => (cue._tag === "Word" ? [] : [cue.atMs]))])]
    .concat(durationMs)
    .toSorted((a, b) => a - b)
  const stepAt = (tag: "Morph" | "Diagram", ms: number): number =>
    cues.reduce((step, cue) => (cue._tag === tag && cue.atMs <= ms ? cue.step : step), 0)

  const at = (state: StageClockState, ms: number): StageClockState => {
    const positionMs = Math.min(Math.max(Number.isNaN(ms) ? 0 : ms, 0), durationMs)
    const status =
      positionMs >= durationMs && state.status !== "idle"
        ? "ended"
        : state.status === "ended" || (state.status === "idle" && positionMs > 0)
          ? "paused"
          : state.status
    // A whole caption is there at once, so what's shown is how it stands just before the next one.
    const shownMs = state.reducedMotion
      ? (captions[countUntil(captions, positionMs)] ?? durationMs + 1) - 1
      : positionMs
    const waiting = status === "idle" && !state.reducedMotion
    return {
      ...state,
      status,
      positionMs,
      currentWordIndex: waiting ? -1 : countUntil(starts, shownMs) - 1,
      currentMorphStep: stepAt("Morph", shownMs),
      currentDiagramStep: stepAt("Diagram", shownMs)
    }
  }
  /** Nothing would move and nothing would be heard, so there's nothing to wait for. */
  const settled = (state: StageClockState): StageClockState =>
    state.status === "playing" && state.reducedMotion && (state.muted || !voiced) ? at(state, durationMs) : state
  const seek =
    (ms: number): Move =>
    (state) =>
      // Past the end is the end, even for a clock that hasn't started.
      settled(at(state.status === "idle" && ms >= durationMs ? { ...state, status: "paused" } : state, ms))

  const machine: StageMachine = {
    start: ({ muted = false, pace = 1, reducedMotion = false } = {}) =>
      at(
        {
          status: "idle",
          positionMs: 0,
          durationMs,
          pace,
          muted,
          reducedMotion,
          currentWordIndex: -1,
          currentMorphStep: 0,
          currentDiagramStep: 0
        },
        0
      ),
    play: (state) => {
      if (state.status === "playing") return state
      const from = state.positionMs >= durationMs ? 0 : state.positionMs
      return settled(at({ ...state, status: "playing" }, from))
    },
    pause: (state) => (state.status === "playing" ? { ...state, status: "paused" } : state),
    seek,
    seekToWord: (wordIndex) => seek(starts[Math.min(Math.max(Math.trunc(wordIndex), 0), starts.length - 1)] ?? 0),
    tick: (ms) => (state) => (state.status === "playing" ? at(state, Math.max(state.positionMs, ms)) : state),
    setPace: (pace) => (state) => ({ ...state, pace }),
    setMuted: (muted) => (state) => settled({ ...state, muted }),
    setReducedMotion: (reducedMotion) => (state) => settled(at({ ...state, reducedMotion }, state.positionMs)),
    takeOver: (state) => {
      const wordMs = state.status === "ended" ? durationMs : (starts[state.currentWordIndex] ?? 0)
      return settled(at({ ...state, durationMs }, state.status === "idle" ? 0 : wordMs))
    },
    stepForward: (state) => seek(stops.find((ms) => ms > state.positionMs) ?? durationMs)(state),
    stepBackward: (state) => {
      const before = state.positionMs - (state.status === "playing" ? GRACE_MS : 0)
      return seek(stops.findLast((ms) => ms < before) ?? 0)(state)
    },
    nextMs: (positionMs) => cues.find(({ atMs }) => atMs > positionMs)?.atMs ?? durationMs
  }
  return machine
}

/** The marks and parts that have come by now, in order. */
export const stageCuesBy = ({ cues, words }: StageTimeline, state: StageClockState): ReadonlyArray<BeatCue> =>
  cues.flatMap((cue) =>
    // Counted in words, so a clock that hasn't started has only what comes before the first.
    cue._tag === "Stage" && Math.min(cue.cue.word, words.length) <= state.currentWordIndex + 1 ? [cue.cue] : []
  )

/** Which caption is being said. */
export const captionAt = ({ words }: StageTimeline, { currentWordIndex }: StageClockState): number =>
  words[Math.max(currentWordIndex, 0)]?.captionIndex ?? 0
