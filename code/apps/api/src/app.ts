import { Layer } from "effect"
import { McpProtocol, McpServer } from "effect/ai"
import { HttpServer } from "effect/http"
import { Grader, SERVER_INFO, TutorRegistrations } from "@tutor/core"
import { ConsentRoutes } from "./auth/consentRoutes.ts"
import { DirectoryMiddleware } from "./auth/d1Session.ts"
import { DeviceCodeRoutes } from "./auth/deviceCode.ts"
import { EmailLinkRoutes } from "./auth/emailLink.ts"
import { McpAuthMiddleware } from "./auth/middleware.ts"
import { SignInRoutes } from "./auth/signInRoutes.ts"
import { WebAppLive } from "./config.ts"
import { ApiDocs, ApiRoutes } from "./http/api.ts"
import { BillingRoutes } from "./http/billingRoutes.ts"
import { StudioRoutes } from "./http/studioRoutes.ts"
import { UnsubscribeRoutes } from "./http/unsubscribeRoutes.ts"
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
  Layer.provide(McpAuthMiddleware.layer),
  // Only a tool that can't be described as JSON Schema fails here, which is a bug and not a condition to handle.
  Layer.orDie
)

/**
 * Every route the API Worker answers: MCP at /mcp; OAuth, the device flow, an app's sign-in by mail, sign-in and consent; and the typed API under
 * /api. Beside it stand the few calls a contract can't say: the live socket, the export as a file, an upload's bytes,
 * Stripe's webhook and one-click unsubscribe. The Worker gives it services over Cloudflare's bindings, and tests and the
 * dev server give it their own.
 */
export const AppRoutes = Layer.mergeAll(
  McpRoutes,
  ApiRoutes,
  ApiDocs,
  WebRoutes,
  SignInRoutes,
  ConsentRoutes.pipe(Layer.provide(DirectoryMiddleware.layer)),
  DeviceCodeRoutes,
  EmailLinkRoutes,
  BillingRoutes,
  StudioRoutes,
  UnsubscribeRoutes
).pipe(Layer.provide([HttpServer.layerServices, Grader.reported, WebAppLive]))
