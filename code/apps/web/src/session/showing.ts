/** Which beat the page shows, and what state its session is in. Everything here is worked out, and nothing is kept. */
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { type Shown, stageOf, watched } from "@tutor/client/sessionStage"
import type { TutorWait } from "@tutor/ui/session-stage/logic"
import type { BoardSpec } from "./Board.ts"
import type { SessionModel } from "./definition.ts"
import { taught } from "./hostedStage.ts"
import { type LiveCourse } from "@tutor/client/stage"

export interface Showing extends Shown {
  /** How the wait is going, while the tutor has the answer. */
  readonly wait: TutorWait
  /** The tutor's words are still coming in, so there's no pace to keep and nothing to answer yet. */
  readonly streaming: boolean
}

/** What an agent of the learner's has on the stage. */
const byAgent = (model: SessionModel, live: LiveCourse): Showing | undefined => {
  const shown = watched(model, live, { nobody: "other" })
  if (shown === undefined) return undefined
  // With no agent there any more, nobody is thinking about it.
  const wait = live.course.activeAgent === null ? "lost" : model.slow ? "slow" : "waiting"
  return { ...shown, wait, streaming: false }
}

/**
 * What's on the stage, whoever teaches. Nothing, while an agent's session hasn't shown anything yet or is over, or
 * before our own tutor's first turn.
 */
export const showing = (model: SessionModel, live: LiveCourse): Showing | undefined =>
  model.teacher === "here" ? taught(model, live) : byAgent(model, live)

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
