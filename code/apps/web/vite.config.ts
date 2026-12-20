import { defineConfig } from "vite"

/**
 * Browser-only build. src/forward.ts is the Worker's main and serves dist through ASSETS.
 *
 * Each page but Today is loaded on its first visit (`Component.lazy` in App.ts). What every page shares is split by
 * where it comes from, so no chunk passes the 500 kB warning and a change to the app leaves the libraries cached.
 */
export default defineConfig({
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
