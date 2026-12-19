/**
 * The web Worker's entry. The site's hostname is the origin the API advertises (sign-in links, OAuth metadata,
 * the MCP resource), so the API's paths go to the API Worker through its service binding (one origin,
 * first-party cookies) and everything else is the built app.
 */
interface Env {
  readonly API: { fetch(request: Request): Promise<Response> }
  readonly ASSETS: { fetch(request: Request): Promise<Response> }
}

/**
 * Paths the API Worker answers: the web app's /api, Better Auth, OAuth, sign-in and MCP. They are Cloudflare
 * `run_worker_first` globs, and the stack passes this same list, so a page load of these paths reaches this
 * Worker instead of getting the single-page app's shell.
 */
export const API_ROUTES = [
  "/api/*",
  "/auth/*",
  "/oauth/*",
  "/mcp",
  "/mcp/*",
  "/.well-known/*",
  "/authorize",
  "/sign-in"
]

export const isApiPath = (pathname: string) =>
  API_ROUTES.some((route) => (route.endsWith("/*") ? pathname.startsWith(route.slice(0, -1)) : pathname === route))

export default {
  fetch: (request: Request, env: Env) =>
    isApiPath(new URL(request.url).pathname) ? env.API.fetch(request) : env.ASSETS.fetch(request)
}
