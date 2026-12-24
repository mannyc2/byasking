import { describe, expect, it } from "@effect/vitest"
import { CourseId, EventRecord } from "@tutor/domain"
import { Schema } from "effect"
import { filteredSessions, pastSessions } from "../src/learner/history.ts"

const id = (n: number) => `0196f1a4-0000-7000-8000-${String(n).padStart(12, "0")}`
const decode = Schema.decodeUnknownSync(Schema.Array(EventRecord))

/** Events in order, each this many minutes in. */
const recorded = (...events: ReadonlyArray<readonly [minutes: number, agent: string, event: object]>) =>
  decode(
    events.map(([minutes, agent, event], i) => {
      const at = Date.UTC(2026, 11, 18, 9, minutes)
      const actor = { client: "test", tokenId: "token-1", agent }
      return { seq: i + 1, eventId: id(i + 1), schemaVersion: 1, occurredAt: at, recordedAt: at, actor, event }
    })
  )

const skill = (name: string) => ({ id: name.toLowerCase(), name, prerequisites: [] })
const enrolled = (courseId: string, title: string, ...names: ReadonlyArray<string>) => ({
  _tag: "Enrolled",
  courseId,
  title,
  version: 1,
  skills: names.map(skill)
})
const started = (session: string, courseId: string) => ({ _tag: "SessionStarted", session, courseId })
const checked = (n: number, session: string, courseId: string, skillId: string, outcome: string) => ({
  _tag: "CheckRecorded",
  checkId: id(n),
  session,
  courseId,
  skillId,
  kind: "review",
  outcome,
  prompted: false,
  hintCount: 0,
  confidence: null,
  targetLevel: 2,
  timeZone: null,
  misconceptions: [],
  resolvedMisconceptions: [],
  answerRef: null,
  grader: { _tag: "Agent" }
})

const events = recorded(
  [0, "claude_code", enrolled("logic", "Logic", "Tables", "Validity")],
  [0, "cursor", enrolled("geometry", "Geometry", "Area")],
  [1, "claude_code", started("s1", "logic")],
  [3, "claude_code", checked(101, "s1", "logic", "tables", "wrong")],
  [5, "claude_code", checked(102, "s1", "logic", "validity", "correct")],
  [9, "claude_code", checked(103, "s1", "logic", "tables", "correct")],
  [20, "cursor", started("s2", "geometry")],
  [22, "cursor", checked(104, "s2", "geometry", "area", "correct")],
  [23, "cursor", { _tag: "CheckVoided", courseId: "geometry", skillId: "area", checkId: id(104) }],
  // The page's own session, opened to ask for a level.
  [30, "web", started("s3", "logic")]
)

describe("a learner's record, read as sessions", () => {
  it("puts each check under its skill in the session that asked it, newest session first", () => {
    const [geometry, logic, ...rest] = pastSessions(events)
    expect(rest).toEqual([])
    expect(geometry).toMatchObject({ course: "Geometry", agent: "cursor", minutes: 2 })
    expect(logic).toMatchObject({ course: "Logic", agent: "claude_code", minutes: 8 })
    expect(logic?.skills).toEqual([
      { skillId: "tables", name: "Tables", outcomes: ["wrong", "correct"], removed: 0 },
      { skillId: "validity", name: "Validity", outcomes: ["correct"], removed: 0 }
    ])
  })

  it("counts a grade that was taken back as removed, and not as how the skill went", () => {
    expect(pastSessions(events)[0]?.skills).toEqual([{ skillId: "area", name: "Area", outcomes: [], removed: 1 }])
  })

  it("keeps only the skills with the grade asked for, and the sessions that have one", () => {
    const wrong = filteredSessions(events, { course: undefined, kind: "wrong" })
    expect(wrong.map(({ course, skills }) => [course, skills.map(({ name }) => name)])).toEqual([["Logic", ["Tables"]]])
    const geometry = filteredSessions(events, { course: CourseId.make("geometry"), kind: "all" })
    expect(geometry.map(({ course }) => course)).toEqual(["Geometry"])
  })
})
