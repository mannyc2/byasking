import { Context, Schema } from "effect"
import { SCOPES } from "@tutor/capability"
import { Agent, LearnerId, TokenId } from "@tutor/domain"

export const Scope = Schema.Literals(SCOPES)
export type Scope = typeof Scope.Type

/** Where a learner's data lives: `g` for global, `e` for kept in the EU. */
export const Jurisdiction = Schema.Literals(["g", "e"])
export type Jurisdiction = typeof Jurisdiction.Type

/**
 * Who is calling. The learner only ever comes from the token; no tool takes a learner id. Settings such as the time
 * zone are the learner's data, so they live in the learner's store and not here.
 */
export const Principal = Schema.Struct({
  learnerId: LearnerId,
  tokenId: TokenId,
  /** OAuth client id, or "personal" for an stp_ token. */
  client: Schema.String,
  agent: Agent,
  scopes: Schema.Array(Scope),
  jurisdiction: Jurisdiction
})
export type Principal = typeof Principal.Type

export class CurrentPrincipal extends Context.Service<CurrentPrincipal, Principal>()(
  "@tutor/core/principal/CurrentPrincipal"
) {}
