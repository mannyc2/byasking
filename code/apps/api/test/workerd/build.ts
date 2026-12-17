import { fileURLToPath } from "node:url"
import { build } from "vite"

/** Bundles entry.ts into one ES module for workerd, the way a Worker is built: browser-safe code, workerd's own modules left out. */
export const bundle = async (outDir: string): Promise<string> => {
  await build({
    configFile: false,
    logLevel: "warn",
    resolve: { conditions: ["workerd", "worker", "browser", "import", "default"] },
    ssr: { noExternal: true, target: "webworker" },
    build: {
      ssr: fileURLToPath(new URL("./entry.ts", import.meta.url)),
      outDir,
      emptyOutDir: true,
      minify: false,
      target: "es2022",
      rolldownOptions: {
        external: [/^cloudflare:/, /^node:/],
        output: { format: "es", entryFileNames: "entry.js" }
      }
    }
  })
  return `${outDir}/entry.js`
}
