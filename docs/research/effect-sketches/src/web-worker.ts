// apps/web/src/worker.ts (sketch): the browser-only build's `main`.
// The adapter has no /api forward of its own, so this Worker does it.
interface Fetcher {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  readonly API: Fetcher; // service binding to the Api Worker
  readonly ASSETS: Fetcher; // the app's client build
}

export default {
  fetch: (request: Request, env: Env): Promise<Response> =>
    new URL(request.url).pathname.startsWith("/api/") ? env.API.fetch(request) : env.ASSETS.fetch(request),
};
