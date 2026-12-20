import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider"
import { Clock, DateTime, Effect, Schema } from "effect"
import { Agent } from "@tutor/domain"

/** An agent that can reach a learner's courses, and when it was let in. */
export interface ConnectedAgent {
  readonly agent: Agent
  readonly createdAt: DateTime.Utc
}

/** What a grant's metadata says. `approveConsent` writes it, and the library hands it back untyped. */
const isGrantNote = Schema.is(Schema.Struct({ agent: Agent }))

/** A grant with less than this many seconds left is as good as gone by the time anyone reads about it. */
const LAST_SECONDS = 60

/** The agents a user's grants let in, read to the last page. Grants that have lapsed, or are about to, are left out. */
export const agentsOfGrants = Effect.fn("agentsOfGrants")(function* (
  oauth: Pick<OAuthHelpers, "listUserGrants">,
  userId: string
) {
  const nowSeconds = (yield* Clock.currentTimeMillis) / 1000
  const agents: Array<ConnectedAgent> = []
  let cursor: string | undefined
  do {
    const from = cursor
    const page = yield* Effect.promise(() => oauth.listUserGrants(userId, from === undefined ? {} : { cursor: from }))
    for (const { createdAt, expiresAt, metadata } of page.items) {
      if (expiresAt !== undefined && expiresAt - nowSeconds < LAST_SECONDS) continue
      if (isGrantNote(metadata)) {
        agents.push({ agent: metadata.agent, createdAt: DateTime.makeUnsafe(createdAt * 1000) })
      }
    }
    cursor = page.cursor
  } while (cursor !== undefined)
  return agents
})
