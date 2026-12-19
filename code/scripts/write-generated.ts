/**
 * Writes skills/socratic-tutor/SKILL.md from the skill the MCP server serves, so the copy people install by hand can't
 * drift from it. Run: node --experimental-strip-types scripts/write-generated.ts (a test fails when it's stale).
 * The databases' migrations come from drizzle-kit instead: `pnpm db:generate` in packages/auth or packages/learner-store.
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { SKILL_MD } from "../packages/core/src/skill.ts"

mkdirSync("skills/socratic-tutor", { recursive: true })
writeFileSync("skills/socratic-tutor/SKILL.md", SKILL_MD)
console.log("written")
