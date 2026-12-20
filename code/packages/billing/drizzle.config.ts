import { defineConfig } from "drizzle-kit"

/** Billing's D1 tables. Generate with `pnpm --filter @tutor/billing db:generate`; the folder is applied at deploy. */
export default defineConfig({
  dialect: "sqlite",
  driver: "d1-http",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  breakpoints: true
})
