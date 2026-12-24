import { defineConfig } from "vite"
import { API_ROUTES } from "./src/forward.ts"

/** Where the dev server's API is: `apps/e2e`'s, unless told otherwise. */
const api = process.env["TUTOR_API"] ?? "http://127.0.0.1:5290"

/** The paths `forward.ts` sends to the API Worker, sent to the API here: `/api/*` is a prefix, `/sign-in` just itself. */
const proxied = (route: string) => (route.endsWith("/*") ? `^${route.slice(0, -1)}` : `^${route}(\\?|$)`)

/**
 * Browser-only build. src/forward.ts is the Worker's main and serves dist through ASSETS.
 *
 * Each page but Today is loaded on its first visit (`Component.lazy` in App.ts). Effect has its own chunk, so a change
 * to the app leaves it cached. The bundler places the rest by which pages use it: only the pages that draw load the
 * drawing library, which holds as long as our packages stay free of side effects (`sideEffects` in each package.json).
 */
export default defineConfig({
  server: { proxy: Object.fromEntries(API_ROUTES.map((route) => [proxied(route), { target: api, ws: true }])) },
  build: {
    outDir: "dist",
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: "effect", test: /[\\/]node_modules[\\/]effect[\\/]dist[\\/]/ }] }
      }
    },
    chunkSizeWarningLimit: 900
  }
})
