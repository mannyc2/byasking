import { defineConfig } from "vite"

// Browser-only build. src/forward.ts is the Worker's main and serves dist through ASSETS.
export default defineConfig({ build: { outDir: "dist" } })
