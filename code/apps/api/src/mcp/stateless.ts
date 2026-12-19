import { type Cause, Layer } from "effect"
import { McpProtocol, McpServer } from "effect/ai"
import { type CurrentPrincipal, type LearnerStore, SERVER_INFO, TutorRegistrations } from "@tutor/core"
import { McpAuthMiddleware } from "../auth/middleware.ts"
import type { ClientInteraction } from "../v3Bridge.ts"
import { InteractionMiddleware } from "./clientInteraction.ts"

/** What the tools may use in a call. Written out because core's own type for this is still `any` on this branch. */
const registrations: Layer.Layer<
  never,
  Cause.IllegalArgumentError,
  McpServer.McpServer | McpServer.McpRequest.From<"Requires", CurrentPrincipal | LearnerStore | ClientInteraction>
> = TutorRegistrations

/**
 * MCP 2026-07-28 at /mcp: one request, one short-lived server, nothing kept between calls. The auth middleware gives
 * each call its caller and their store, and a tool can ask the learner a question through ClientInteraction.
 */
export const McpRoutes = McpServer.layerHttpRequestScoped({
  ...SERVER_INFO,
  path: "/mcp",
  protocols: [McpProtocol.v2026_07_28],
  registrations: registrations.pipe(Layer.provide(InteractionMiddleware.layer))
}).pipe(
  Layer.provide(McpAuthMiddleware.layer),
  // Only a tool that can't be described as JSON Schema fails here, which is a bug and not a condition to handle.
  Layer.orDie
)
