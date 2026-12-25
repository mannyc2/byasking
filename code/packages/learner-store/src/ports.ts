import { Effect, Option } from "effect"
import { WriteRefused } from "@tutor/domain"
import { CallerCalls, OwnCalls, type Principal, TranscriptStore } from "@tutor/core"
import { type KeyStatus, KeyVault, noKey } from "@tutor/core/ports/KeyVault"
import type { LearnerClient } from "./client.ts"
import { madeBy, portOver } from "./wire.ts"

const DEFAULT_TURN_LIMIT = 1000

/** The learner's Anthropic API key, by its name in their vault. */
export const ANTHROPIC_KEY = "anthropic_api_key"

const configured = (status: { readonly lastFour: string; readonly updatedAt: KeyStatus["updatedAt"] }): KeyStatus => ({
  configured: true,
  ...status
})

/**
 * Every per-learner port `@tutor/core` needs, over a typed {@link LearnerClient}, bound to one caller. `own` is each port
 * that core's tables of calls describe; the other two say more than the object's methods do.
 */
export const learnerPorts = (client: LearnerClient, principal: Principal) => ({
  own: { ...portOver(CallerCalls, madeBy(CallerCalls, client, principal)), ...portOver(OwnCalls, client) },
  transcripts: TranscriptStore.of({
    appendTurns: (turns) =>
      client.appendTurns({ principal, turns }).pipe(
        Effect.mapBoth({
          onSuccess: ({ inserted }) => inserted,
          onFailure: (reason) => new WriteRefused({ reason })
        })
      ),
    listTurns: (externalSessionId) => client.listTurns({ externalSessionId, limit: DEFAULT_TURN_LIMIT, after: null })
  }),
  vault: KeyVault.of({
    putAnthropicKey: (value) => Effect.map(client.putSecret({ name: ANTHROPIC_KEY, value }), configured),
    getAnthropicKey: client.getSecret({ name: ANTHROPIC_KEY }),
    keyStatus: Effect.map(
      client.secretStatus({ name: ANTHROPIC_KEY }),
      Option.match({ onNone: () => noKey, onSome: configured })
    ),
    deleteAnthropicKey: client.deleteSecret({ name: ANTHROPIC_KEY })
  })
})
