import { Layer } from "effect"
import { McpProtocol, McpServer } from "effect/ai"
import { SERVER_INFO, TutorRegistrations } from "@tutor/core"
import { McpAuthMiddleware } from "../auth/middleware.ts"
import { InteractionMiddleware } from "./clientInteraction.ts"

/**
 * MCP 2026-07-28 at /mcp: one request, one short-lived server, nothing kept between calls. The auth middleware gives
 * each call its caller and their data, and a tool can ask the learner a question through ClientInteraction.
 */
export const McpRoutes = McpServer.layerHttpRequestScoped({
  ...SERVER_INFO,
  path: "/mcp",
  protocols: [McpProtocol.v2026_07_28],
  registrations: TutorRegistrations.pipe(Layer.provide(InteractionMiddleware.layer))
}).pipe(
  Layer.provide(McpAuthMiddleware.layer),
  // Only a tool that can't be described as JSON Schema fails here, which is a bug and not a condition to handle.
  Layer.orDie
)
