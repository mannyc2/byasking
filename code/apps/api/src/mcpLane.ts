import { Context, Layer } from "effect"
import { McpProtocol, McpServer } from "effect/ai"
import { HttpRouter } from "effect/http"
import { CurrentPrincipal, LearnerStore, type Principal, SERVER_INFO, TutorRegistrations } from "@tutor/core"

/**
 * The stateless lane (MCP 2026-07-28): one request, one short-lived server, nothing kept between calls.
 * The principal and the learner's store are request services, set by the router after it checks the token.
 */
export const makeStatelessLane = (options: { readonly allowedOrigins?: ReadonlyArray<string> } = {}) => {
  const app = McpServer.layerHttpRequestScoped({
    ...SERVER_INFO,
    path: "/mcp",
    protocols: [McpProtocol.v2026_07_28],
    registrations: TutorRegistrations,
    ...(options.allowedOrigins ? { allowedOrigins: options.allowedOrigins } : {})
  })
  const { handler, dispose } = HttpRouter.toWebHandler(app as unknown as Layer.Layer<never, never, any>, { disableLogger: true })
  return {
    dispose,
    handle: (request: Request, principal: Principal, store: LearnerStore["Service"]) =>
      (handler as (r: Request, c: Context.Context<any>) => Promise<Response>)(
        request,
        Context.make(CurrentPrincipal, principal).pipe(Context.add(LearnerStore, store))
      )
  }
}
