/** Which beat the screen shows, and what state its session is in. Everything here is worked out, and nothing is kept. */
import { type Shown, type StoredOnStage, watched } from "@tutor/client/sessionStage"
import type { LiveCourse } from "@tutor/client/stage"
import { Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import type { SessionModel } from "./model.ts"

export interface Showing extends Shown {
  readonly on: StoredOnStage
}

/** What's on the stage. Nothing, while the course's session hasn't shown anything yet. */
export const showing = (model: SessionModel, live: LiveCourse): Showing | undefined =>
  watched(model, live, { nobody: "hosted", thinking: model.turn?.state === "thinking" })

export const shownIn = (model: SessionModel, live: AsyncResult.AsyncResult<LiveCourse, unknown>): Showing | undefined =>
  Option.getOrUndefined(Option.map(AsyncResult.value(live), (now) => showing(model, now)))
