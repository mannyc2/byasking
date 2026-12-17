import { Effect, Layer } from "effect"
import { McpServer } from "effect/ai"
import { covers } from "@tutor/capability"
import { contractByName } from "./contracts.ts"
import { CurrentPrincipal } from "./principal.ts"
import { SKILL_MD, SKILL_URI } from "./skill.ts"
import { TutorTools } from "./surfaces.ts"

/**
 * Hides tools the caller's scopes don't cover, on tools/list and on calls. The router has already refused a call
 * whose Mcp-Name needs a scope the token lacks; this keeps tools/list honest and backs that check up.
 */
export const ScopeVisibility = McpServer.visibility(({ target }) =>
  Effect.map(CurrentPrincipal, (p) => {
    const contract = contractByName.get(target)
    return contract === undefined || covers(p.scopes, contract.scope)
  })
)

const skillBody = SKILL_MD.replace(/^---[\s\S]*?---\n/, "")

/** Every MCP registration: tools, the skill, and the prompt fallback. Request services come from the router. */
export const TutorRegistrations = Layer.mergeAll(
  McpServer.toolkit(TutorTools.toolkit).pipe(Layer.provide(ScopeVisibility.layer), Layer.provide(TutorTools.layer)),
  McpServer.skill({ uri: SKILL_URI, files: { "SKILL.md": SKILL_MD } }),
  McpServer.prompt({
    name: "tutor",
    title: "Socratic tutor",
    description: "How to tutor with these tools. Use it when your client doesn't load the socratic-tutor skill.",
    content: () => Effect.succeed(skillBody)
  })
)

export const SERVER_INFO = {
  name: "socratic-tutor",
  version: "0.0.1",
  instructions: "Tutoring tools for one learner. Load the socratic-tutor skill (or the tutor prompt) before teaching."
} as const
