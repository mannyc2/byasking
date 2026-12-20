import { Layer } from "effect"
import { McpProtocol, McpServer } from "effect/ai"
import { HttpServer } from "effect/http"
import { Grader, SERVER_INFO, TutorRegistrations } from "@tutor/core"
import { ConsentRoutes } from "./auth/consentRoutes.ts"
import { DirectoryMiddleware } from "./auth/d1Session.ts"
import { DeviceCodeRoutes } from "./auth/deviceCode.ts"
import { McpAuthMiddleware } from "./auth/middleware.ts"
import { SignInRoutes } from "./auth/signInRoutes.ts"
import { WebAppLive } from "./config.ts"
import { AgentRoutes } from "./http/agentRoutes.ts"
import { ApiDocs, ApiRoutes, BoardsLive, LearnerPortsMiddleware } from "./http/api.ts"
import { BillingRoutes } from "./http/billingRoutes.ts"
import { CourseRoutes } from "./http/courseRoutes.ts"
import { DiagramRoutes } from "./http/diagramRoutes.ts"
import { GrantRoutes } from "./http/grantRoutes.ts"
import { SettingsRoutes } from "./http/settingsRoutes.ts"
import { StageRoutes } from "./http/stageRoutes.ts"
import { StudioRoutes } from "./http/studioRoutes.ts"
import { WebRoutes } from "./http/webRoutes.ts"
import { SessionApp } from "./mcp/app.ts"
import { InteractionMiddleware } from "./mcp/clientInteraction.ts"

/**
 * MCP 2026-07-28 at /mcp: one request, one short-lived server. The token check says who is calling, then the caller's
 * own ports (stage, diagrams, skill map, settings, keys, grades) are opened over their object, and the session app
 * `show_beat` names is served beside the tools.
 */
export const McpRoutes = McpServer.layerHttpRequestScoped({
  ...SERVER_INFO,
  path: "/mcp",
  protocols: [McpProtocol.v2026_07_28],
  registrations: Layer.mergeAll(TutorRegistrations.pipe(Layer.provide(InteractionMiddleware.layer)), SessionApp)
}).pipe(
  Layer.provide(LearnerPortsMiddleware.combine(McpAuthMiddleware).layer),
  // Only a tool that can't be described as JSON Schema fails here, which is a bug and not a condition to handle.
  Layer.orDie
)

/**
 * Every route the API Worker answers: MCP at /mcp; OAuth, the device flow, sign-in and consent; and the web app's /api,
 * as typed contracts and as the routers for settings, connected agents, the stage, diagrams, the catalogue, the course
 * studio, billing and the hosted agent. The Worker gives it services over Cloudflare's bindings, and tests give it fakes.
 */
export const AppRoutes = Layer.mergeAll(
  McpRoutes,
  ApiRoutes,
  ApiDocs,
  WebRoutes,
  SignInRoutes,
  ConsentRoutes.pipe(Layer.provide(DirectoryMiddleware.layer)),
  DeviceCodeRoutes,
  SettingsRoutes,
  GrantRoutes,
  StageRoutes,
  DiagramRoutes,
  CourseRoutes,
  StudioRoutes,
  BillingRoutes,
  AgentRoutes
).pipe(Layer.provide(BoardsLive), Layer.provide([HttpServer.layerServices, Grader.reported, WebAppLive]))
