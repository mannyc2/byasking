import { describe, expect, it } from "@effect/vitest"
import { toolContracts } from "@tutor/core"
import { agentContracts, agentTools, isHostable } from "../src/tools.ts"

const names = Object.keys(agentTools.tools).sort()
const manage = ["configure_byo_key", "delete_course", "export_my_data", "void_check"]

describe("agentTools", () => {
  it("is exactly the hosted read and write tools", () => {
    expect(names).toEqual([
      "cancel_job",
      "create_course",
      "end_session",
      "get_course",
      "get_due_reviews",
      "get_job",
      "get_skill_history",
      "import_session",
      "list_courses",
      "record_answer",
      "request_level_change",
      "start_session",
      "whoami"
    ])
  })

  it("never holds a manage tool", () => {
    for (const name of manage) expect(names).not.toContain(name)
    for (const contract of agentContracts) expect(contract.spec.scope).not.toBe("tutor:manage")
  })

  it("never holds a tool that reaches outside or asks the learner through their client", () => {
    for (const contract of agentContracts) {
      expect(contract.spec.annotations.openWorld ?? false).toBe(false)
      expect(isHostable(contract)).toBe(true)
    }
  })

  it("grades answers itself: record_answer replaces the self-graded record_check", () => {
    expect(names).toContain("record_answer")
    expect(names).not.toContain("record_check")
  })

  it("leaves out every core tool that is manage scoped", () => {
    const managed = toolContracts.filter((contract) => contract.spec.scope === "tutor:manage")
    expect(managed.map((contract) => contract.contractName).sort()).toEqual(manage)
    for (const contract of managed) expect(isHostable(contract)).toBe(false)
  })

  it("refuses read and write tools that are open-world or elicit", () => {
    const base = { contractName: "x", spec: { scope: "tutor:read" as const, annotations: {} } }
    expect(isHostable(base)).toBe(true)
    expect(isHostable({ ...base, spec: { ...base.spec, annotations: { openWorld: true } } })).toBe(false)
    expect(isHostable({ ...base, spec: { ...base.spec, mcp: { usesElicitation: true } } })).toBe(false)
    expect(isHostable({ ...base, spec: { ...base.spec, scope: "tutor:manage" } })).toBe(false)
  })
})
