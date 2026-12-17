/**
 * The web Worker's entry. The site has no /api forward of its own, so /api goes to the API Worker through its
 * service binding (one origin, first-party cookies) and everything else is the built app.
 */
interface Env {
  readonly API: { fetch(request: Request): Promise<Response> }
  readonly ASSETS: { fetch(request: Request): Promise<Response> }
}

export default {
  fetch: (request: Request, env: Env) =>
    new URL(request.url).pathname.startsWith("/api/") ? env.API.fetch(request) : env.ASSETS.fetch(request)
}
