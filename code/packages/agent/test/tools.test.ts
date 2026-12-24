import { describe, expect, it } from "@effect/vitest"
import { apiContracts, toolContracts } from "@tutor/core"
import { agentContracts, agentTools, isHostable, RECOVERABLE, talkTools } from "../src/tools.ts"

const names = Object.keys(agentTools.tools).sort()
/** Every tool in `@tutor/core` that manages the account, sorted. A new one belongs here, and never in the agent. */
const manage = ["configure_byo_key", "delete_course", "export_my_data", "publish_course", "void_check"]

describe("agentTools", () => {
  it("is exactly the hosted read and write tools", () => {
    expect(names).toEqual([
      "cancel_job",
      "check_diagram",
      "create_course",
      "end_session",
      "find_beats",
      "get_course",
      "get_diagram",
      "get_due_reviews",
      "get_job",
      "get_passage",
      "get_skill_history",
      "guide_diagram",
      "import_session",
      "list_courses",
      "patch_diagram",
      "read_answer",
      "record_answer",
      "record_board_action",
      "request_level_change",
      "search_corpus",
      "show_beat",
      "show_diagram",
      "start_session",
      "update_stage",
      "whoami"
    ])
  })

  it("is only the learner's record where there is no stage to draw on", () => {
    expect(Object.keys(talkTools.tools).sort()).toEqual([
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

  it("never lets the model talk its way around a check or a level that wasn't recorded", () => {
    for (const name of ["record_answer", "request_level_change", "start_session"]) {
      expect(RECOVERABLE.has(name)).toBe(false)
    }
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

  it("leaves out what only the learner's own pages may do, such as correcting a grade", () => {
    expect(apiContracts.manage.map((contract): string => contract.contractName)).toEqual(
      expect.arrayContaining(["correct_grade", "delete_course", "export_my_data", "void_check", "create_token"])
    )
    for (const contract of apiContracts.manage) {
      expect(isHostable(contract)).toBe(false)
      expect(names).not.toContain(contract.contractName)
    }
  })

  it("refuses read and write tools that are open-world or elicit", () => {
    const base = { contractName: "x", spec: { scope: "tutor:read" as const, annotations: {} } }
    expect(isHostable(base)).toBe(true)
    expect(isHostable({ ...base, spec: { ...base.spec, annotations: { openWorld: true } } })).toBe(false)
    expect(isHostable({ ...base, spec: { ...base.spec, mcp: { usesElicitation: true } } })).toBe(false)
    expect(isHostable({ ...base, spec: { ...base.spec, scope: "tutor:manage" } })).toBe(false)
  })
})
