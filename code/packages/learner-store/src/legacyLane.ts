import { Context, Layer } from "effect"
import { McpProtocol, McpServer } from "effect/ai"
import { HttpRouter } from "effect/http"
import { CurrentPrincipal, LearnerStore, type Principal, SERVER_INFO, TutorRegistrations } from "@tutor/core"

/**
 * The legacy lane (MCP 2025-11-25) for clients that still open sessions. It needs a long-lived server, so it
 * runs inside the learner's Durable Object: sessions live as long as the object stays awake, and a client whose
 * session is gone gets 404 and starts a new one, as that protocol expects. The router sends a request here only
 * after it checked the token, and passes the principal along with it.
 */
export const makeLegacyLane = () => {
  const app = McpServer.layerHttp({
    ...SERVER_INFO,
    path: "/mcp",
    protocols: [McpProtocol.v2025_11_25],
    registrations: TutorRegistrations,
    maxSessions: 32,
    allowSessionTermination: true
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
