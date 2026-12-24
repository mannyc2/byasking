import { LearnerMethods } from "./rpc.ts"
import { type ClientOf, clientOf } from "./wire.ts"

/** The Learner object's methods, typed, over a stub. Transport failures are defects; declared failures are typed. */
export type LearnerClient<R = never> = ClientOf<typeof LearnerMethods, R>

/** Builds the typed client over `send`, usually `stub.call`: one encoded call to the learner's object. */
export const learnerClient = <R>(send: Parameters<typeof clientOf<typeof LearnerMethods, R>>[1]): LearnerClient<R> =>
  clientOf(LearnerMethods, send)
