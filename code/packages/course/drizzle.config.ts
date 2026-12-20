import { defineConfig } from "drizzle-kit"

/** The catalogue's D1 tables. Generate with `pnpm --filter @tutor/course db:generate`; deploys apply the folder. */
export default defineConfig({
  dialect: "sqlite",
  driver: "d1-http",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  breakpoints: true
})
