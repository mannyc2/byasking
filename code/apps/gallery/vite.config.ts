import { defineConfig } from "vitest/config"

const entry = (file: string) => new URL(file, import.meta.url).pathname

export default defineConfig({
  resolve: {
    alias: [
      { find: /^react-native\/Libraries\/StyleSheet\/process\w+$/, replacement: entry("./src/native/react-native.ts") }
    ]
  },
  test: {
    // Through Vite, so the tests draw iOS views with the same stand-ins as the browser.
    server: { deps: { inline: [/@effect\/ui-native/] } }
  },
  build: {
    outDir: "dist",
    rolldownOptions: {
      treeshake: {
        // Our packages' modules only declare things. Knowing that, the bundler gives a frame the overlays its own
        // exhibit draws, and not every one that shares an index with it. Other packages say for themselves.
        moduleSideEffects: (id) => !/\/packages\/(design-system|diagram|ui|domain|core)\/src\/.*\.ts$/.test(id)
      },
      input: {
        main: entry("./index.html"),
        frame: entry("./frame.html")
      }
    }
  }
})
