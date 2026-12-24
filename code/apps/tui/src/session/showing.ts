/** Which beat the screen shows, and what state its session is in. Everything here is worked out, and nothing is kept. */
import { type OnStage, paced, placeOf, type Shown, type Standing, standingOf } from "@tutor/client/sessionStage"
import type { Beat } from "@tutor/ui/session-stage/logic"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { SessionModel, Turn } from "./definition.ts"
import { isHere } from "@tutor/client/hostedTurn"
import { lessonOf, turnNow } from "./talk.ts"
import { type LiveCourse } from "@tutor/client/stage"

export interface Showing extends Shown {
  /** The exchange with the tutor here that's the newest thing on the stage. */
  readonly turn: Turn | undefined
  /** What the tutor says under the scene: the beat's words, or a reply that came without a beat of its own. */
  readonly says: Pick<Beat, "says" | "ask">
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
  on.source === undefined || (course.activeAgent !== null && isHere(course.activeAgent))

const standing = (model: SessionModel, live: LiveCourse, on: OnStage, turn: Turn | undefined): Standing => {
  if (model.viewing !== null || turn === undefined) return standingOf(model, live, on)
  return turn.state !== "going" ? "AwaitingAnswer" : turn.reply === "" ? "AwaitingTutor" : "Playing"
}

/** What's on the stage. Nothing, while nobody has shown anything yet or the session is over. */
export const showing = (model: SessionModel, live: LiveCourse): Showing | undefined => {
  const { at, ids } = lessonOf(model, live)
  const index = placeOf(ids, model.viewing)
  const on = at(index)
  if (on === undefined) return undefined
  const turn = turnNow(model, ids.at(-1) ?? null)
  const stands = standing(model, live, on, turn)
  const replaying = stands === "Replaying"
  return {
    live,
    agent: live.course.activeAgent ?? (on.source === undefined ? "hosted" : "other"),
    index,
    count: ids.length,
    on,
    turn: replaying ? undefined : turn,
    standing: stands,
    says: !replaying && turn?.beat === null ? { says: turn.reply === "" ? [] : [turn.reply] } : on.beat,
    ...paced(model, on, stands, turn === undefined)
  }
}

export const shownIn = (model: SessionModel, live: AsyncResult.AsyncResult<LiveCourse, unknown>) => {
  const now = liveNow(live)
  return now === undefined ? undefined : showing(model, now)
}
