/** Which beat the screen shows, and what state its session is in. Everything here is worked out, and nothing is kept. */
import type { Agent } from "@tutor/domain"
import { type Beat, sceneAt, type Scene, sessionStage, type SessionState } from "@tutor/ui/session-stage/logic"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { LiveCourse } from "../live.ts"
import type { OnStage } from "./beats.ts"
import type { SessionModel, Turn } from "./definition.ts"
import { isHere, lessonOf, turnNow } from "./talk.ts"

/** Where the session is, by the shell's own names, without what its buttons do. */
export type Standing = Exclude<SessionState<never>["_tag"], "Starting" | "Ended" | "LeasedElsewhere">

export interface Showing {
  readonly live: LiveCourse
  readonly agent: Agent
  /** Its place among the beats, from 0. */
  readonly index: number
  readonly count: number
  readonly on: OnStage
  /** The exchange with the tutor here that's the newest thing on the stage. */
  readonly turn: Turn | undefined
  readonly standing: Standing
  /** What the tutor says under the scene: the beat's words, or a reply that came without a beat of its own. */
  readonly says: Pick<Beat, "says" | "ask">
  /** How many words are out. `undefined` once all of them are. */
  readonly revealed: number | undefined
  /** The scene with what the words have changed on it so far. */
  readonly scene: Scene
}

/**
 * The course as it's known now. While the app is connecting again it shows what it last read, which counts as
 * unconnected whatever it said then: with the whole server gone, nothing else says so.
 */
export const liveNow = (live: AsyncResult.AsyncResult<LiveCourse, unknown>): LiveCourse | undefined =>
  Option.getOrUndefined(
    Option.map(AsyncResult.value(live), (now) => ({ ...now, connected: now.connected && !live.waiting }))
  )

/** The tutor here hears an answer as the next thing said to it. An agent of the learner's reads it off the stage. */
export const talksHere = ({ live: { course }, on }: Pick<Showing, "live" | "on">) =>
  on.session === undefined || (course.activeAgent !== null && isHere(course.activeAgent))

const standingOf = (
  model: SessionModel,
  { connected, stage }: LiveCourse,
  { beat, session, words }: OnStage,
  turn: Turn | undefined
): Standing => {
  if (model.viewing !== null) return "Replaying"
  if (turn !== undefined) {
    return turn.state !== "going" ? "AwaitingAnswer" : turn.reply === "" ? "AwaitingTutor" : "Playing"
  }
  if (model.reached && !connected) return "Offline"
  if (model.answered || (session !== undefined && stage.pendingAnswer?.beatId === session.beatId)) {
    return "AwaitingTutor"
  }
  if (model.revealed < words) return model.paused ? "Paused" : "Playing"
  // A beat with nothing to ask stays up as it was said, until the tutor goes on.
  return beat.ask === undefined ? "Playing" : "AwaitingAnswer"
}

/** What's on the stage. Nothing, while nobody has shown anything yet or the session is over. */
export const showing = (model: SessionModel, live: LiveCourse): Showing | undefined => {
  const { at, ids } = lessonOf(model, live)
  const latest = ids.length - 1
  const viewed = model.viewing === null ? -1 : ids.indexOf(model.viewing)
  const index = viewed === -1 ? latest : viewed
  const on = at(index)
  if (on === undefined) return undefined
  const turn = turnNow(model, ids[latest] ?? null)
  const standing = standingOf(model, live, on, turn)
  const speaking = turn === undefined && (standing === "Playing" || standing === "Paused")
  const revealed = speaking && model.revealed < on.words ? model.revealed : undefined
  return {
    live,
    agent: live.course.activeAgent ?? (on.session === undefined ? "hosted" : "other"),
    index,
    count: ids.length,
    on,
    turn: standing === "Replaying" ? undefined : turn,
    standing,
    says: standing !== "Replaying" && turn?.beat === null ? { says: turn.reply === "" ? [] : [turn.reply] } : on.beat,
    revealed,
    scene: sceneAt(on.beat, revealed)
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
