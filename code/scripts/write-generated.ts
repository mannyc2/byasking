/**
 * Writes files generated from code, so the deployed copies can't drift from the source:
 * - skills/socratic-tutor/SKILL.md, the skill the MCP server also serves
 * - packages/auth/migrations/*.sql, the global D1 schema Alchemy applies at deploy
 * Run: node --experimental-strip-types scripts/write-generated.ts (tests fail when these are stale).
 */
import { mkdirSync, writeFileSync } from "node:fs"
import { SKILL_MD } from "../packages/core/src/skill.ts"
import { GLOBAL_MIGRATIONS } from "../packages/auth/src/schema.ts"

mkdirSync("skills/socratic-tutor", { recursive: true })
writeFileSync("skills/socratic-tutor/SKILL.md", SKILL_MD)
mkdirSync("packages/auth/migrations", { recursive: true })
for (const m of GLOBAL_MIGRATIONS) writeFileSync(`packages/auth/migrations/${m.name}.sql`, m.sql.trimStart())
console.log("written")
