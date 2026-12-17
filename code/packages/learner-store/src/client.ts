import { Effect } from "effect"
import { LearnerStore, type Principal, Principal as PrincipalSchema } from "@tutor/core"
import { Schema } from "effect"
import { decodeResult, encodeInput, type WireResult } from "./wire.ts"

/** The minimal stub the Worker needs: Alchemy's typed stub for Learner fits it. */
export interface LearnerStub {
  readonly call: (principal: unknown, tool: string, input: unknown) => Effect.Effect<WireResult, unknown>
  readonly legacy: (principal: unknown, request: Request) => Effect.Effect<Response, unknown>
}

const encodePrincipal = Schema.encodeSync(PrincipalSchema)

/** LearnerStore over the learner's object. Stub failures (a reset, an overload) are defects, retried by the agent. */
export const storeFromStub = (stub: Pick<LearnerStub, "call">, principal: Principal): LearnerStore["Service"] =>
  LearnerStore.of({
    call: (contract, input) =>
      stub.call(encodePrincipal(principal), contract.name, encodeInput(contract, input)).pipe(
        Effect.orDie,
        Effect.flatMap((wire) => decodeResult(contract, wire))
      )
  })

/** Sends one legacy-lane MCP request to the learner's object, where its session lives. */
export const legacyFromStub = (stub: LearnerStub, principal: Principal, request: Request) =>
  stub.legacy(encodePrincipal(principal), request).pipe(Effect.orDie)
