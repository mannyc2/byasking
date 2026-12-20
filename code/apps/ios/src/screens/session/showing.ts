/** Which beat the screen shows, and what state its session is in. Everything here is worked out, and nothing is kept. */
import type { CourseView } from "@tutor/core/views"
import type { Agent } from "@tutor/domain"
import { sceneAt, type Scene, sessionStage, type SessionState } from "@tutor/ui/session-stage/logic"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { LiveCourse } from "../../services/live.ts"
import { type OnStage, onStage } from "./beats.ts"
import type { SessionModel } from "./model.ts"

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
  /** How many words are out. `undefined` once all of them are. */
  readonly revealed: number | undefined
  /** The scene with what the words have changed on it so far. */
  readonly scene: Scene
}

/** Nobody outside teaches this course, so the hosted tutor answers here. */
export const isHosted = ({ activeAgent }: CourseView) => activeAgent === null || activeAgent === "hosted"

/** The session that was open while the screen was has closed. */
export const hasEnded = (model: SessionModel, { stage }: LiveCourse) => model.open && stage.sessionId === null

const standingOf = (model: SessionModel, { connected, stage }: LiveCourse, { source, words }: OnStage): Standing => {
  if (model.viewing !== null) return "Replaying"
  if (model.reached && !connected) return "Offline"
  const thinking = model.turn?.state === "thinking"
  if (model.answered || thinking || stage.pendingAnswer?.beatId === source.beatId) return "AwaitingTutor"
  if (model.revealed < words) return model.paused ? "Paused" : "Playing"
  // A beat with nothing to ask stays up as it was said, until the tutor goes on.
  return source.ask === null ? "Playing" : "AwaitingAnswer"
}

/** What's on the stage. Nothing, while the course's session hasn't shown anything yet. */
export const showing = (model: SessionModel, live: LiveCourse): Showing | undefined => {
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
    agent: course.activeAgent ?? "hosted",
    index,
    count: stage.beats.length,
    on,
    standing,
    revealed,
    scene: sceneAt(on.beat, revealed)
  }
}

export const shownIn = (model: SessionModel, live: AsyncResult.AsyncResult<LiveCourse, unknown>): Showing | undefined =>
  Option.getOrUndefined(Option.map(AsyncResult.value(live), (now) => showing(model, now)))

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
