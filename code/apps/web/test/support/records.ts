/** What the API says about the learner's past, as it says it on the wire. */

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

export const CHECK_RIGHT = uuid(101)
export const CHECK_WRONG = uuid(102)
export const CHECK_PARTLY = uuid(103)

/** Two checks of Logic's truth tables, the older one wrong, with an idea that tripped the learner up and was cleared. */
export const truthTablesHistory = {
  checks: [
    {
      checkId: CHECK_RIGHT,
      at: "2026-12-18T09:05:00.000Z",
      kind: "review",
      outcome: "correct",
      prompted: false,
      hintCount: 0,
      targetLevel: 2,
      misconceptions: [],
      resolvedMisconceptions: ["reads_or_as_exclusive"],
      voided: false
    },
    {
      checkId: CHECK_WRONG,
      at: "2026-12-17T09:05:00.000Z",
      kind: "practice",
      outcome: "wrong",
      prompted: true,
      hintCount: 1,
      targetLevel: 2,
      misconceptions: ["reads_or_as_exclusive"],
      resolvedMisconceptions: [],
      voided: false
    }
  ],
  levelChanges: [],
  nextBefore: null
}

/** Logic with its truth tables reviewed yesterday and due again in three days. */
export const logicReviewed = {
  courseId: "logic",
  title: "Logic",
  version: 1,
  skills: [
    {
      skillId: "truth-tables",
      name: "Truth tables",
      prerequisites: [],
      level: 2,
      dueAt: "2026-12-22T09:05:00.000Z",
      misconceptions: []
    },
    {
      skillId: "validity",
      name: "Validity",
      prerequisites: ["truth-tables"],
      level: 0,
      dueAt: null,
      misconceptions: ["takes_truth_for_validity"]
    }
  ],
  nextSkill: { skillId: "validity", name: "Validity", level: 0 },
  activeAgent: null
}

const record = (seq: number, occurred: string, agent: string, event: Record<string, unknown>) => ({
  seq,
  eventId: uuid(seq),
  schemaVersion: 1,
  occurredAt: Date.parse(occurred),
  recordedAt: Date.parse(occurred),
  actor: { client: "test", tokenId: "token-1", agent },
  event
})

const check = (checkId: string, session: string, courseId: string, skillId: string, outcome: string) => ({
  _tag: "CheckRecorded",
  checkId,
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

/**
 * A session of Logic with Claude Code yesterday, with two checks, and one of Geometry with Cursor this morning. The
 * page's own session of Logic, with no checks, isn't teaching and stays out of History.
 */
export const exported = {
  events: [
    record(1, "2026-12-01T09:00:00.000Z", "claude_code", {
      _tag: "Enrolled",
      courseId: "logic",
      title: "Logic",
      version: 1,
      skills: [
        { id: "truth-tables", name: "Truth tables", prerequisites: [] },
        { id: "validity", name: "Validity", prerequisites: ["truth-tables"] }
      ]
    }),
    record(2, "2026-12-01T09:00:00.000Z", "cursor", {
      _tag: "Enrolled",
      courseId: "geometry",
      title: "Geometry",
      version: 1,
      skills: [{ id: "area", name: "Area", prerequisites: [] }]
    }),
    record(3, "2026-12-18T09:00:00.000Z", "claude_code", { _tag: "SessionStarted", session: "s1", courseId: "logic" }),
    record(4, "2026-12-18T09:05:00.000Z", "claude_code", check(CHECK_RIGHT, "s1", "logic", "truth-tables", "correct")),
    record(5, "2026-12-18T09:10:00.000Z", "claude_code", check(CHECK_WRONG, "s1", "logic", "validity", "wrong")),
    record(6, "2026-12-18T09:25:00.000Z", "claude_code", {
      _tag: "SessionEnded",
      session: "s1",
      courseId: "logic",
      focusNext: null,
      nextStep: null
    }),
    record(7, "2026-12-19T07:30:00.000Z", "cursor", { _tag: "SessionStarted", session: "s2", courseId: "geometry" }),
    record(8, "2026-12-19T07:40:00.000Z", "cursor", check(CHECK_PARTLY, "s2", "geometry", "area", "partial")),
    record(9, "2026-12-19T08:00:00.000Z", "web", { _tag: "SessionStarted", session: "s3", courseId: "logic" })
  ],
  nextAfterSeq: null
}

/** What starting and ending the page's own session answer. */
export const sessionStarted = {
  sessionId: "s9",
  dueReviews: [],
  focus: null,
  nextStep: null,
  openMisconceptions: [],
  otherAgent: null
}
export const sessionEnded = { dueReviews: 0, nextDueAt: null }

/** A raise the evidence doesn't support yet. */
export const notEarned = {
  _tag: "LevelChangeNotEarned",
  skillId: "truth-tables",
  missing: ["A correct check on a different day", "A check without hints"],
  blocked: "checks_missing"
}

/** The words on a page that join two values with a separator, as decision 14 bans: "Logic · 3 skills". */
export const separatorsIn = (text: string) => [...text.matchAll(/\S\s+[·•|/—–-]\s+\S/gu)].map(([found]) => found)
