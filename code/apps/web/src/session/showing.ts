/** Which beat the page shows, and what state its session is in. Everything here is worked out, and nothing is kept. */
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { Agent } from "@tutor/domain"
import { sceneAt, type Scene, sessionStage, type SessionState, type TutorWait } from "@tutor/ui/session-stage/logic"
import type { BoardSpec } from "./Board.ts"
import { type OnStage, onStage, type StoredOnStage } from "./beats.ts"
import type { SessionModel } from "./definition.ts"
import { taught } from "./hostedStage.ts"
import type { LiveCourse } from "./SessionLive.ts"

/** Where the session is, by the shell's own names, without what its buttons do. */
export type Standing = Exclude<SessionState<never>["_tag"], "Starting" | "Ended" | "LeasedElsewhere">

export interface Showing {
  readonly live: LiveCourse
  readonly agent: Agent
  /** Its place among the session's beats, from 0. */
  readonly index: number
  readonly count: number
  readonly on: OnStage
  readonly standing: Standing
  /** How the wait is going, while the tutor has the answer. */
  readonly wait: TutorWait
  /** The tutor's words are still coming in, so there's no pace to keep and nothing to answer yet. */
  readonly streaming: boolean
  /** How many words are out. `undefined` once all of them are. */
  readonly revealed: number | undefined
  /** The scene with what the words have changed on it so far. */
  readonly scene: Scene
}

const standingOf = (
  model: SessionModel,
  { connected, stage }: LiveCourse,
  { source, words }: StoredOnStage
): Standing => {
  if (model.viewing !== null) return "Replaying"
  if (model.reached && !connected) return "Offline"
  if (model.answered || stage.pendingAnswer?.beatId === source.beatId) return "AwaitingTutor"
  if (model.revealed < words) return model.paused ? "Paused" : "Playing"
  // A beat with nothing to ask stays up as it was said, until the tutor goes on.
  return source.ask === null ? "Playing" : "AwaitingAnswer"
}

/** What an agent of the learner's has on the stage. */
const watched = (model: SessionModel, live: LiveCourse): Showing | undefined => {
  const { course, stage } = live
  const latest = stage.beats.length - 1
  const viewed = model.viewing === null ? -1 : stage.beats.findIndex(({ beatId }) => beatId === model.viewing)
  const index = viewed === -1 ? latest : viewed
  const on = onStage(stage, index)
  if (on === undefined) return undefined
  const standing = standingOf(model, live, on)
  const speaking = standing === "Playing" || standing === "Paused"
  const revealed = speaking && model.revealed < on.words ? model.revealed : undefined
  return {
    live,
    agent: course.activeAgent ?? "other",
    index,
    count: stage.beats.length,
    on,
    standing,
    // With no agent there any more, nobody is thinking about it.
    wait: course.activeAgent === null ? "lost" : model.slow ? "slow" : "waiting",
    streaming: false,
    revealed,
    scene: sceneAt(on.beat, revealed)
  }
}

/**
 * What's on the stage, whoever teaches. Nothing, while an agent's session hasn't shown anything yet or is over, or
 * before our own tutor's first turn.
 */
export const showing = (model: SessionModel, live: LiveCourse): Showing | undefined =>
  model.teacher === "here" ? taught(model, live) : watched(model, live)

export const shownIn = (model: SessionModel, live: AsyncResult.AsyncResult<LiveCourse, unknown>): Showing | undefined =>
  Option.getOrUndefined(Option.map(AsyncResult.value(live), (now) => showing(model, now)))

/** The column's width less its padding, and a phone's. */
const ROOM = { wide: 680, narrow: 340 }

/** What to draw, when a diagram is on the stage. */
export const boardSpec = (
  model: SessionModel,
  live: AsyncResult.AsyncResult<LiveCourse, unknown>
): BoardSpec | undefined => {
  const shown = shownIn(model, live)
  if (shown === undefined || shown.scene._tag !== "Diagram") return undefined
  const { on, scene, standing } = shown
  const board = on.source?.scene._tag === "Diagram" ? on.source.scene.board : undefined
  const stage = stageOf(standing)
  return {
    beat: on.beat.id,
    diagram: scene,
    ...(board === undefined ? {} : { board }),
    dims: stage === "focusing" || stage === "replaying",
    width: model.wide ? ROOM.wide : ROOM.narrow
  }
}

/** What can be done on the stage, which the shell works out from the same state. */
export const stageOf = (standing: Standing) => {
  switch (standing) {
    case "Playing":
    case "Offline":
    case "AwaitingAnswer":
      return sessionStage({ _tag: standing })
    case "AwaitingTutor":
      return sessionStage({ _tag: standing, wait: "waiting" })
    case "Paused":
      return sessionStage({ _tag: standing, onResume: undefined })
    case "Replaying":
      return sessionStage({ _tag: standing, onReturn: undefined })
  }
}
