// apps/web/website.ts (sketch, Alchemy 2.0.0-beta.88)
// Website.EffectUI is a Worker built from the app's vite.config.ts.
// A Worker resource in `env` becomes a service binding
// (@alchemy.run/cloudflare src/Workers/WorkerAsyncBindings.ts, toBinding).
import * as Cloudflare from "@alchemy.run/cloudflare";
import type Api from "./api-worker.ts";

declare const ApiWorker: typeof Api;

export default Cloudflare.Website.EffectUI("Web", {
  rootDir: "apps/web",
  main: "src/worker.ts", // client-rendered app; this Worker sits in front of /api
  env: { API: ApiWorker }, // service binding to the Api Worker
  assets: { runWorkerFirst: ["/api/*"] }, // other paths are assets; deep links get the app shell
});
