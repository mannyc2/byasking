import { defineConfig } from "vite"

const entry = (file: string) => new URL(file, import.meta.url).pathname

export default defineConfig({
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
