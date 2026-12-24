/** What a read that failed means for the screen that asked. */
import { ApiFailed, isApiFailed } from "@tutor/core/client"
import { Cause, Option } from "effect"
import { AsyncResult } from "effect/reactivity"
import { cannotManage } from "./api.ts"

/** The call that failed. Anything else that went wrong reads as no answer. */
export const failedCall = (cause: Cause.Cause<unknown>): ApiFailed => {
  const error = Cause.squash(cause)
  return isApiFailed(error) ? error : new ApiFailed({ status: 0 })
}

/** The status of the call that failed, or 0 when no answer came back. */
export const statusOf = (cause: Cause.Cause<unknown>) => failedCall(cause).status

/** The read is one this app's sign-in may not make, and the website's may. */
export const needsManage = (cause: Cause.Cause<unknown>) => cannotManage(failedCall(cause))

/** A failure with nothing to show past it: nothing came before it, or the sign-in ran out. A passing one isn't. */
export const isBroken = <A, E>(result: AsyncResult.AsyncResult<A, E>): result is AsyncResult.Failure<A, E> =>
  AsyncResult.isFailure(result) && (Option.isNone(result.previousSuccess) || statusOf(result.cause) === 401)
