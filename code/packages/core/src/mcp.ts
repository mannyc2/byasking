import { Effect, Layer } from "effect"
import * as McpServer from "effect/ai/McpServer"
import { toToolkit } from "@tutor/capability"
import { McpCapabilities, toolContracts } from "./capabilities/index.ts"
import { SKILL_MD, SKILL_URI } from "./skill.ts"
import { gateVisibility, SurfaceMiddleware } from "./surface.ts"

export const TutorTools = toToolkit(toolContracts)

/** Hides the tools a caller's scopes don't cover or their client can't use. */
export const GateVisibility = gateVisibility(toolContracts)

/** Every tool call passes here: the surface is read first, then the gate decides. */
export const McpGate = GateVisibility.combine(SurfaceMiddleware)

// The blank lines after the front matter go too, so the prompt opens on its heading.
const skillBody = SKILL_MD.replace(/^---[\s\S]*?---\n+/, "")

/**
 * Everything the MCP server registers: the tools, the skill, and the same words as a prompt for clients without
 * skills. The services each request brings (the caller, their store, jobs and transcripts) come from the router.
 */
export const TutorRegistrations = Layer.mergeAll(
  McpServer.toolkit(TutorTools.toolkit).pipe(
    Layer.provide(McpGate.layer),
    Layer.provide(TutorTools.layer),
    Layer.provide(McpCapabilities)
  ),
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
  version: "0.3.0",
  instructions: "Tutoring tools for one learner. Load the socratic-tutor skill (or the tutor prompt) before teaching."
} as const
