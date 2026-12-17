import { Context, Schema } from "effect"
import { Scope as ScopeLiteral } from "./scope.ts"
import { LearnerId, TokenId } from "@tutor/domain"

/** Who is calling. The learner only ever comes from the token; no tool takes a learner id. */
export const Principal = Schema.Struct({
  learnerId: LearnerId,
  tokenId: TokenId,
  /** OAuth client id, or "personal" for an stp_ token. */
  client: Schema.String,
  agent: Schema.Literals(["claude_code", "claude_ai", "cursor", "chatgpt", "web", "hosted", "other"]),
  scopes: Schema.Array(ScopeLiteral),
  /** The learner's own time zone setting; checks without one fall back to it. */
  timeZone: Schema.String
})
export type Principal = typeof Principal.Type

export class CurrentPrincipal extends Context.Service<CurrentPrincipal, Principal>()("tutor/core/CurrentPrincipal") {}
