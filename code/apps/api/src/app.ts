import { Layer } from "effect"
import { HttpServer } from "effect/http"
import { Grader } from "@tutor/core"
import { ConsentRoutes } from "./auth/consentRoutes.ts"
import { DirectoryMiddleware } from "./auth/d1Session.ts"
import { SignInRoutes } from "./auth/signInRoutes.ts"
import { WebAppLive } from "./config.ts"
import { ApiDocs, ApiRoutes } from "./http/api.ts"
import { WebRoutes } from "./http/webRoutes.ts"
import { McpRoutes } from "./mcp/stateless.ts"

/**
 * Every route the API Worker answers: MCP at /mcp, OAuth, sign-in, and the web app's /api. The Worker gives it services
 * over Cloudflare's bindings, and tests give it fakes.
 */
export const AppRoutes = Layer.mergeAll(
  McpRoutes,
  ApiRoutes,
  ApiDocs,
  WebRoutes,
  SignInRoutes,
  ConsentRoutes.pipe(Layer.provide(DirectoryMiddleware.layer))
).pipe(Layer.provide([HttpServer.layerServices, Grader.reported, WebAppLive]))
