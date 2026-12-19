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
    rollupOptions: {
      input: {
        main: entry("./index.html"),
        frame: entry("./frame.html")
      }
    }
  }
})
