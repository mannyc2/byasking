import { NativeVitest } from "@effect/ui-native/node"
import { defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [NativeVitest.plugin()],
  // `server.test.ts` runs the app against the API's own routes, which reach for Workers' built-in module.
  resolve: {
    alias: {
      "cloudflare:workers": new URL("../api/test/cloudflareWorkersStub.ts", import.meta.url).pathname
    }
  },
  test: { server: { deps: { inline: ["@cloudflare/workers-oauth-provider"] } } }
})
