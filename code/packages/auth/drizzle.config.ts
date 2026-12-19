import { defineConfig } from "drizzle-kit"

/** The global D1 directory. Generate with `pnpm --filter @tutor/auth db:generate`; Alchemy applies the folder at deploy. */
export default defineConfig({
  dialect: "sqlite",
  driver: "d1-http",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  breakpoints: true
})
