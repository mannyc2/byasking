import { Console, Effect, Layer, Ref } from "effect"
import { AccountDirectory } from "@tutor/auth"
import { directoryD1 } from "@tutor/auth/db/memory"
import type { LearnerId } from "@tutor/domain"
import { learnerClient, type WireResult } from "@tutor/learner-store"
import { AccountAccess } from "../../src/background/deleteAccount.ts"
import { SignInRecords } from "../../src/workflows/deleteAccountWorkflow.ts"

import { FailureCounter, type FailurePoint } from "../../src/errorReporter.ts"
import { directoryOver, Learners } from "../../src/services.ts"
import { BillingMemory } from "./billing.ts"
import { CatalogueMemory } from "./catalogue.ts"
import { CryptoLive } from "../../src/testing/bindings.ts"

/** What the fakes saw: calls to objects by learner, what was revoked and forgotten by user, log lines, failure points. */
interface Seen {
  readonly calls: Array<string>
  readonly revoked: Array<string>
  readonly forgotten: Array<string>
  readonly lines: Array<string>
  readonly points: Array<FailurePoint>
}

/** How many of each the fakes say they revoked, forgot or closed. */
interface Counts {
  readonly grants: number
  readonly sockets: number
}

/**
 * What the cron and the workflows run on: the directory on a fake D1, fake access, and learners' objects that wipe on
 * request, answer `wake` with the next alarm `nextOf` gives, and fail for anyone in `broken`, as forgetting the sign-in
 * records of a user in it does. The objects speak the wire the real stub does, so the client in between is the real one.
 */
export const backgroundWorld = (
  { grants, sockets }: Counts,
  nextOf: (learnerId: LearnerId) => number | null = () => null
) => {
  const seen: Seen = { calls: [], revoked: [], forgotten: [], lines: [], points: [] }
  const broken = Ref.makeUnsafe<ReadonlyArray<string>>([])
  const answerOf = (method: string, learnerId: LearnerId) => {
    if (method === "wipeAll") return { tables: 14, sockets }
    const at = method === "wake" ? nextOf(learnerId) : null
    return at === null ? null : { at, reason: "review_due" }
  }
  const recording: Console.Console = {
    ...globalThis.console,
    info: (...args) => void seen.lines.push(args.join(" ")),
    error: (...args) => void seen.lines.push(args.join(" "))
  }
  const layer = Layer.mergeAll(
    directoryOver(directoryD1().d1),
    Layer.mock(Learners, {
      object: ({ learnerId }) =>
        learnerClient((method) =>
          Effect.gen(function* () {
            seen.calls.push(`${method} ${learnerId}`)
            if ((yield* Ref.get(broken)).includes(learnerId)) return yield* Effect.die(`${learnerId} is unreachable`)
            return { _tag: "Success", value: answerOf(method, learnerId) } satisfies WireResult
          })
        )
    }),
    Layer.succeed(AccountAccess, {
      revokeGrants: (userId) => Effect.sync(() => (seen.revoked.push(`grants ${userId}`), grants)),
      endSessions: (userId) => Effect.sync(() => (seen.revoked.push(`sessions ${userId}`), 1))
    }),
    Layer.succeed(SignInRecords, {
      forget: (userId) =>
        Effect.gen(function* () {
          if ((yield* Ref.get(broken)).includes(userId))
            return yield* Effect.die(`${userId}'s records can't be reached`)
          seen.forgotten.push(userId)
          return 4
        })
    }),
    Layer.succeed(FailureCounter, { writeDataPoint: (point) => void seen.points.push(point) }),
    Layer.succeed(Console.Console, recording),
    CatalogueMemory,
    BillingMemory
  ).pipe(Layer.provideMerge(CryptoLive))
  return { seen, broken, layer }
}

/** Signs a user up, and answers their learner's id. */
export const signUp = (userId: string) =>
  Effect.map(
    Effect.flatMap(AccountDirectory, (d) => d.ensureLearner({ userId, jurisdiction: "g" })),
    (row) => row.learnerId
  )
