import { defineConfig } from "drizzle-kit"

/** The Learner Durable Object's SQLite. Generate with `pnpm --filter @tutor/learner-store db:generate`. */
export default defineConfig({
  dialect: "sqlite",
  driver: "durable-sqlite",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  breakpoints: true
})
