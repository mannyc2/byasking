import { readFileSync } from "node:fs"
import { describe, expect, it } from "@effect/vitest"
import { SKILL_MD, toolContracts } from "../src/index.ts"

const file = new URL("../../../skills/socratic-tutor/SKILL.md", import.meta.url)

describe("SKILL.md", () => {
  it("is the same text the server hands out (scripts/write-generated.ts writes it)", () => {
    expect(readFileSync(file, "utf8")).toBe(SKILL_MD)
  })
  it("only names tools that exist", () => {
    const named = new Set([...SKILL_MD.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)].map((match) => match[1]))
    const tools = new Set<string | undefined>(toolContracts.map((contract) => contract.contractName))
    // The one other snake_case word is the example of a misconception code.
    expect([...named].filter((name) => !tools.has(name))).toEqual(["confuses_area_with_side"])
  })
  it("has none of the old loop left in it", () => {
    for (const gone of ["answerSummary", "note_misconception", "read_answer", "show_beat", "1,500"]) {
      expect(SKILL_MD).not.toContain(gone)
    }
  })
})
