import { describe, expect } from "@effect/vitest"
import { Effect } from "effect"
import { McpSchema } from "effect/ai"
import { JobRunner, SKILL_MD, SKILL_URI, toolContracts } from "../src/index.ts"
import { bothModes, connect, course, everything, newCourse, principal, uuid } from "./world.ts"
import { test } from "../../domain/test/effectTest.ts"

const names = (connection: Parameters<typeof connect>[0]) =>
  Effect.gen(function* () {
    const { client } = yield* connect(connection)
    return (yield* client.listTools()).tools.map((tool) => tool.name)
  })

const readTools = new Set([
  "whoami",
  "get_settings",
  "list_courses",
  "get_course",
  "get_due_reviews",
  "get_skill_history",
  "get_job",
  "read_answer",
  "guide_diagram",
  "check_diagram",
  "get_diagram",
  "list_diagrams",
  "browse_courses",
  "search_corpus",
  "get_passage",
  "find_beats",
  "get_course_counts"
])
const writeTools = new Set([
  "create_course",
  "edit_skill_map",
  "start_session",
  "record_check",
  "request_level_change",
  "end_session",
  "cancel_job",
  "show_beat",
  "update_stage",
  "show_diagram",
  "patch_diagram",
  "record_board_action",
  "copy_course",
  "add_source",
  "report_course"
])
const manageTools = new Set(["publish_course", "delete_course", "void_check", "export_my_data", "configure_byo_key"])
const allTools = toolContracts.map((c): string => c.contractName)
const tagOf = (result: McpSchema.CallToolResult) => result._meta?.[McpSchema.TOOL_ERROR_META_KEY]
const text = (result: McpSchema.CallToolResult) =>
  result.content.map((part) => (part.type === "text" ? part.text : part.type)).join("\n")

/** The pause a call stops with. Anything else is a bug in the test or the tool. */
const paused = <A, E>(call: Effect.Effect<A, E>) =>
  Effect.filterOrElse(
    Effect.flip(call),
    (error) => error instanceof McpSchema.InputRequired,
    (error) => Effect.die(error)
  )

/** A course with an open session, over MCP. */
const tutoring = Effect.gen(function* () {
  const connected = yield* connect({ caller: everything, capabilities: bothModes })
  yield* connected.call("create_course", newCourse)
  yield* connected.call("start_session", { eventId: uuid(2), courseId: "logic" })
  return connected
})
const check = {
  sessionId: `s_${uuid(2)}`,
  skillId: "tables",
  kind: "practice",
  outcome: "correct",
  prompted: false,
  hintCount: 0,
  targetLevel: 1
}

describe("which tools a client sees", () => {
  test("follows its scopes", function* () {
    expect([...readTools, ...writeTools, ...manageTools].sort()).toEqual([...allTools].sort())
    expect(yield* names({ caller: principal(["tutor:read"]), capabilities: bothModes })).toEqual(
      allTools.filter((name) => readTools.has(name))
    )
    expect(yield* names({ caller: principal(["tutor:write"]), capabilities: bothModes })).toEqual(
      allTools.filter((name) => readTools.has(name) || writeTools.has(name))
    )
    expect(yield* names({ caller: everything, capabilities: bothModes })).toEqual(allTools)
    expect(yield* names({ caller: principal([]), capabilities: bothModes })).toEqual([])
  })

  test("follows what the client can do: no way to ask, no tool that asks", function* () {
    const asking = ["delete_course", "configure_byo_key"]
    const seen = (capabilities: object) =>
      Effect.map(names({ caller: everything, capabilities }), (all) => all.filter((name) => asking.includes(name)))
    expect(yield* seen({})).toEqual([])
    expect(yield* seen({ elicitation: {} })).toEqual(["delete_course"])
    expect(yield* seen({ elicitation: { form: {} } })).toEqual(["delete_course"])
    expect(yield* seen({ elicitation: { url: {} } })).toEqual(["configure_byo_key"])
    expect(yield* seen(bothModes)).toEqual(asking)
  })

  test("holds for calls too, not only for the listing", function* () {
    const reader = yield* connect({ caller: principal(["tutor:read"]), capabilities: bothModes })
    const refused = yield* Effect.flip(reader.call("create_course", newCourse))
    expect(refused).toMatchObject({ code: McpSchema.INVALID_PARAMS_ERROR_CODE })
    expect((yield* reader.call("list_courses")).structuredContent).toEqual({ courses: [] })
    const plain = yield* connect({ caller: everything })
    expect(yield* Effect.flip(plain.call("delete_course", { eventId: uuid(9), courseId: "logic" }))).toMatchObject({
      code: McpSchema.INVALID_PARAMS_ERROR_CODE
    })
  })
})

describe("a tutoring session", () => {
  test("answers a check with one short line, and the client with the whole result", function* () {
    const { call } = yield* tutoring
    const first = yield* call("record_check", { ...check, eventId: uuid(3), misconceptions: ["mixes_up_or"] })
    expect(text(first)).toBe(
      "Recorded. Level 0. For level 1: 1 more correct check. Next review 1970-01-02T00:00:00.000Z. Open misconceptions: mixes_up_or."
    )
    expect(first.structuredContent).toEqual({
      skillId: "tables",
      level: 0,
      dueAt: "1970-01-02T00:00:00.000Z",
      misconceptions: ["mixes_up_or"],
      loweredFrom: null,
      raiseEligible: false,
      missing: ["1 more correct check"]
    })
    const second = yield* call("record_check", {
      ...check,
      eventId: uuid(4),
      resolvedMisconceptions: ["mixes_up_or"]
    })
    expect(text(second)).toBe(
      "Recorded. Level 0. Level 1 is earned: call request_level_change. Next review 1970-01-02T00:00:00.000Z."
    )
    const raised = yield* call("request_level_change", {
      eventId: uuid(5),
      sessionId: check.sessionId,
      skillId: "tables",
      expectedLevel: 0,
      to: 1
    })
    expect(text(raised)).toBe("Now level 1. Next skill: tables.")
  })

  test("carries a short next step and a focus to the next session", function* () {
    const { call } = yield* tutoring
    const ended = yield* call("end_session", {
      eventId: uuid(3),
      sessionId: check.sessionId,
      nextStep: "  Retry the truth table for \u201Cor\u201D ",
      focusNext: "proofs"
    })
    expect(text(ended)).toBe("Session ended. No reviews are planned yet.")
    const next = yield* call("start_session", { eventId: uuid(4), courseId: "logic" })
    expect(next.structuredContent).toMatchObject({
      nextStep: "Retry the truth table for \u201Cor\u201D",
      focus: { skillId: "proofs" },
      otherAgent: null
    })
  })

  test("sends each declared error with its own tag, what happened and the fix", function* () {
    const { call } = yield* tutoring
    const unknown = yield* call("get_course", { courseId: "nope" })
    expect(unknown.isError).toBe(true)
    expect(tagOf(unknown)).toEqual({ kind: "failure", tag: "UnknownCourse" })
    expect(text(unknown)).toContain('No course "nope" for this learner.')
    expect(text(unknown)).toContain("Fix: call list_courses")

    yield* call("record_check", { ...check, eventId: uuid(3) })
    const reused = yield* call("record_check", { ...check, eventId: uuid(3), outcome: "wrong" })
    expect(tagOf(reused)).toEqual({ kind: "failure", tag: "IdempotencyConflict" })
    const early = yield* call("request_level_change", {
      eventId: uuid(4),
      sessionId: check.sessionId,
      skillId: "tables",
      expectedLevel: 0,
      to: 1
    })
    expect(tagOf(early)).toEqual({ kind: "failure", tag: "LevelChangeNotEarned" })
    expect(tagOf(yield* call("get_job", { jobId: "job_none" }))).toEqual({ kind: "failure", tag: "UnknownJob" })
  })

  test("takes no restatement of the talk", function* () {
    const { client } = yield* connect({ caller: everything })
    const { tools } = yield* client.listTools()
    // A source's text and a published course's summary are what an owner writes for the catalogue, not the talk.
    const authoring = new Set(["add_source", "publish_course"])
    const fields = tools
      .filter((tool) => !authoring.has(tool.name))
      .flatMap((tool) => Object.keys(Object(tool.inputSchema).properties ?? {}))
    for (const gone of ["question", "answerSummary", "summary", "text"]) expect(fields).not.toContain(gone)
  })

  test("follows and cancels a job already started", function* () {
    const { call, services } = yield* tutoring
    const request = { _tag: "ImportSession", eventId: uuid(7), courseId: course, externalSessionId: "chat-1" } as const
    const { jobId } = yield* JobRunner.use((jobs) => jobs.startJob(request)).pipe(Effect.provideContext(services))
    expect((yield* call("get_job", { jobId })).structuredContent).toMatchObject({ jobId, status: "working" })
    expect(text(yield* call("cancel_job", { jobId }))).toBe(`Job ${jobId} is cancelled.`)
    expect(tagOf(yield* call("cancel_job", { jobId }))).toEqual({ kind: "failure", tag: "InvalidJobState" })
  })
})

describe("asking the learner", () => {
  const args = { eventId: uuid(8), courseId: "logic" }
  const asked = Effect.gen(function* () {
    const connected = yield* tutoring
    const pause = yield* paused(connected.call("delete_course", args))
    const answer = (response: Record<string, unknown>, requestState = pause.requestState, changed = {}) =>
      connected.client.callTool({
        name: "delete_course",
        arguments: { ...args, ...changed },
        inputResponses: { confirm: response },
        requestState
      })
    return { ...connected, answer, pause }
  })

  test("stops delete_course to ask, then deletes on the same call sent again with a yes", function* () {
    const { answer, call, pause } = yield* asked
    expect(pause.inputRequests?.confirm).toMatchObject({
      method: "elicitation/create",
      params: { mode: "form", requestedSchema: { type: "object", properties: { confirm: { type: "boolean" } } } }
    })
    expect(JSON.stringify(pause.inputRequests)).toContain('Delete the course \\"Logic\\"')
    const done = yield* answer({ action: "accept", content: { confirm: true } })
    expect(done.structuredContent).toEqual({ outcome: "deleted" })
    expect(text(done)).toBe("The course is deleted.")
    expect((yield* call("list_courses")).structuredContent).toEqual({ courses: [] })
  })

  test("deletes nothing on a no, a cancel or an unticked box", function* () {
    const { answer, call } = yield* asked
    const outcomes = yield* Effect.forEach(
      [{ action: "decline" }, { action: "cancel" }, { action: "accept", content: { confirm: false } }],
      (response) => answer(response)
    )
    expect(outcomes.map((o) => o.structuredContent)).toEqual([
      { outcome: "declined" },
      { outcome: "cancelled" },
      { outcome: "declined" }
    ])
    expect((yield* call("list_courses")).structuredContent).toMatchObject({ courses: [{ courseId: "logic" }] })
  })

  test("asks again when a yes was given for another course", function* () {
    const { answer, call } = yield* asked
    yield* call("create_course", { ...newCourse, eventId: uuid(10), courseId: "sets", title: "Sets" })
    const pause = yield* paused(
      answer({ action: "accept", content: { confirm: true } }, undefined, { courseId: "sets" })
    )
    expect(JSON.stringify(pause.inputRequests)).toContain("Sets")
  })

  test("asks again when a yes was given for another delete of the same course", function* () {
    const { answer } = yield* asked
    yield* paused(answer({ action: "accept", content: { confirm: true } }, undefined, { eventId: uuid(11) }))
  })

  test("answers a delete sent again after it went through, without asking, and only that one", function* () {
    const { answer, call } = yield* asked
    yield* answer({ action: "accept", content: { confirm: true } })
    const again = yield* call("delete_course", args)
    expect(again.structuredContent).toEqual({ outcome: "deleted" })
    expect(tagOf(yield* call("delete_course", { ...args, eventId: uuid(11) }))).toEqual({
      kind: "failure",
      tag: "UnknownCourse"
    })
  })

  test("sends the learner to a page for a key, and never offers a form for it", function* () {
    const { client, call } = yield* tutoring
    const pause = yield* paused(call("configure_byo_key"))
    expect(pause.inputRequests?.open).toMatchObject({
      method: "elicitation/create",
      params: { mode: "url", url: "https://tutor.test/settings" }
    })
    const done = yield* client.callTool({
      name: "configure_byo_key",
      arguments: {},
      inputResponses: { open: { action: "accept" } },
      requestState: pause.requestState
    })
    expect(done.structuredContent).toEqual({ outcome: "opened" })
  })
})

describe("the skill", () => {
  test("is served as a resource, and as a prompt without its front matter", function* () {
    const { client } = yield* connect({ caller: principal(["tutor:read"]) })
    const { contents } = yield* client.readResource({ uri: SKILL_URI })
    expect(contents[0]).toMatchObject({ uri: SKILL_URI, text: SKILL_MD })
    const { messages } = yield* client.getPrompt({ name: "tutor" })
    expect(JSON.stringify(messages)).toContain("You teach by asking.")
    expect(JSON.stringify(messages)).not.toContain("name: socratic-tutor")
    expect(messages[0]?.content).toMatchObject({ type: "text", text: expect.stringMatching(/^# Socratic tutor\n/) })
  })
})
