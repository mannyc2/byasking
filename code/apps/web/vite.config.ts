import { defineConfig } from "vite"
import { API_ROUTES } from "./src/forward.ts"

/** Where the dev server's API is: `apps/e2e`'s, unless told otherwise. */
const api = process.env["TUTOR_API"] ?? "http://127.0.0.1:5290"

/** The paths `forward.ts` sends to the API Worker, sent to the API here: `/api/*` is a prefix, `/sign-in` just itself. */
const proxied = (route: string) => (route.endsWith("/*") ? `^${route.slice(0, -1)}` : `^${route}(\\?|$)`)

/**
 * Browser-only build. src/forward.ts is the Worker's main and serves dist through ASSETS.
 *
 * Each page but Today is loaded on its first visit (`Component.lazy` in App.ts). What every page shares is split by
 * where it comes from, so a change to the app leaves the libraries cached. `vendor` is the drawing library and is over
 * the 500 kB warning. Every page loads it, because the API's diagram contracts in `@tutor/core` import its schemas.
 */
export default defineConfig({
  server: { proxy: Object.fromEntries(API_ROUTES.map((route) => [proxied(route), { target: api, ws: true }])) },
  build: {
    outDir: "dist",
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Effect is one package but too big for one chunk: its core, its I/O, and its UI runtime. A group takes what
            // its modules import too, so the core goes first and the others build on it.
            {
              name: "effect",
              test: /[\\/]node_modules[\\/].*[\\/]effect[\\/]dist[\\/](?!ui[\\/]|http|socket|reactivity|rpc)/,
              priority: 4
            },
            {
              name: "effect-io",
              test: /[\\/]node_modules[\\/].*[\\/]effect[\\/]dist[\\/](http|http-api|socket|reactivity|rpc)[\\/]/,
              priority: 3
            },
            { name: "effect-ui", test: /[\\/]node_modules[\\/].*[\\/]effect[\\/]dist[\\/]ui[\\/]/, priority: 2 },
            { name: "vendor", test: /[\\/]node_modules[\\/]/, priority: 1 },
            { name: "ui", test: /[\\/]packages[\\/](ui|design-system|domain|core)[\\/]/, priority: 1 }
          ]
        }
      }
    }
  }
})
