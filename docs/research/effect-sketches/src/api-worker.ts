// Stand-in for apps/api/src/worker.ts so website.ts has a Worker to bind.
import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Effect from "effect/Effect";
import * as HttpServerResponse from "effect/http/HttpServerResponse";

export default Cloudflare.Worker(
  "Api",
  { main: import.meta.url },
  Effect.succeed({ fetch: Effect.succeed(HttpServerResponse.text("ok")) }),
);
