/** What the API says about the learner's past and their sources, as it says it on the wire, and a phone that reads it. */
import { DateTime, Effect, Layer, Ref } from "effect"
import { Locator, type Play } from "effect/ui/testing"
import type { IosRoute } from "../../src/routes.ts"
import { HapticLog } from "../../src/services/haptics.ts"
import { TestClock } from "effect/testing"
import { type Answer, phone, TOKEN } from "./phone.ts"

export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`

export const CHECK_RIGHT = uuid(101)
export const CHECK_WRONG = uuid(102)
export const CHECK_PARTLY = uuid(103)

/** Two hours after the first of the reviews came due, on 19 December 2026. */
export const morning = Date.UTC(2026, 11, 19, 9)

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

export const courses = {
  courses: [
    {
      courseId: "logic",
      title: "Logic",
      version: 1,
      skills: 2,
      due: 0,
      started: false,
      learned: 0,
      nextSkill: null,
      activeAgent: null
    },
    {
      courseId: "geometry",
      title: "Geometry",
      version: 1,
      skills: 1,
      due: 0,
      started: false,
      learned: 0,
      nextSkill: null,
      activeAgent: null
    }
  ]
}

export const record = (seq: number, occurred: string, agent: string, event: Record<string, unknown>) => ({
  seq,
  eventId: uuid(seq),
  schemaVersion: 1,
  occurredAt: Date.parse(occurred),
  recordedAt: Date.parse(occurred),
  actor: { client: "test", tokenId: "token-1", agent },
  event
})

export const check = (checkId: string, session: string, courseId: string, skillId: string, outcome: string) => ({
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
 * A session of Logic with Claude Code yesterday, with two checks, and one of
 * Geometry with Cursor this morning. A session opened only to ask for a
 * level, with no checks, isn't teaching and stays out of History.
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

/** What starting and ending a skill screen's own session answer. */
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

/** A dialogue of Plato's, as a course's source. */
export const meno = {
  source: {
    sourceId: "meno",
    title: "Meno",
    edition: "Oxford, 1903",
    translator: "Benjamin Jowett",
    licence: "Public domain",
    referenceScheme: "stephanus",
    includesOriginal: false,
    status: "ready",
    createdAt: "2026-12-01T09:00:00.000Z"
  },
  units: [
    { ref: "82a", text: "And can you tell me whether virtue is acquired by teaching or by practice?", original: null },
    { ref: "82b", text: "Come hither, boy. He is Greek, and speaks Greek, does he not?", original: null },
    { ref: "82c", text: "Tell me, boy, do you know that a figure like this is a square?", original: null }
  ]
}
export const MENO_PATH = "/api/courses/logic/sources/meno"

export const refused = (status: number) => Response.json({ error: "refused" }, { status })

/** The usual answers for Ada, signed in with two courses, by path. */
export const usual: Record<string, () => Response> = {
  "/api/me": () => Response.json({ email: "ada@example.com" }),
  "/api/reviews/due": () => Response.json({ dueNow: [], dueLaterToday: [], nextDueAt: null }),
  "/api/courses": () => Response.json(courses),
  "/api/courses/logic": () => Response.json(logicReviewed),
  "/api/skills/history": () => Response.json(truthTablesHistory),
  "/api/sessions/start": () => Response.json(sessionStarted),
  "/api/sessions/end": () => Response.json(sessionEnded),
  "/api/export": () => Response.json(exported),
  [MENO_PATH]: () => Response.json(meno)
}

type Answers = Record<string, (method: string, body: string | undefined) => Answer>

/**
 * Ada's phone, signed in, on the morning of 19 December 2026 in Athens. The
 * answers given replace the usual ones, by path; the test may change them.
 */
export const adasPhone = (answers: Answers = {}, saved: Record<string, string> = {}) => {
  const { api, layer } = phone({
    token: TOKEN,
    saved,
    answer: (url, method, body) =>
      answers[url.pathname]?.(method, body) ??
      usual[url.pathname]?.() ??
      Response.json({ _tag: "UnknownCourse", courseId: url.pathname.split("/").at(-1) }, { status: 404 })
  })
  const athens = DateTime.layerCurrentZoneNamed("Europe/Athens").pipe(Layer.orDie)
  return { api, layer: Layer.merge(layer, athens) }
}

/** The API's checks of truth tables. As on the server, a correction takes the check out and records it under a new id. */
export const gradeBook = () => {
  const checks = truthTablesHistory.checks.map((check) => ({ ...check }))
  const answers: Answers = { "/api/skills/history": () => Response.json({ ...truthTablesHistory, checks }) }
  const takesCorrections = (check: (typeof checks)[number]) => {
    answers[`/api/checks/${check.checkId}/correct`] = (_, body) => {
      if (check.voided) return Response.json({ _tag: "UnknownCheck", checkId: check.checkId }, { status: 404 })
      const { eventId, outcome } = JSON.parse(body ?? "{}")
      const again = { ...check, checkId: eventId, outcome }
      check.voided = true
      checks.unshift(again)
      takesCorrections(again)
      const standing = { skillId: "truth-tables", level: 2, dueAt: null, misconceptions: [] }
      return Response.json({ ...standing, checkId: eventId, from: check.outcome, to: outcome })
    }
  }
  for (const check of checks) takesCorrections(check)
  return { answers, checks }
}

/** Sets the clock to the morning, before the app reads the time. */
export const atMorning = TestClock.setTime(morning)

/** The words on screen that join two values with a separator, as decision 14 bans: "Logic · 3 skills". */
export const separatorsIn = (text: string) => [...text.matchAll(/\S\s+[·•|/—–-]\s+\S/gu)].map(([found]) => found)

/** Words anywhere in a text, as a sentence holds them. */
export const text = (words: string) => Locator.text(words, { exact: false })

type Fires = { readonly fire: (locator: Locator.Locator, event: string) => Effect.Effect<void, Play.StepError> }

/** A tap. */
export const press = (locator: Locator.Locator) => (play: Fires) => play.fire(locator, "press")

/** What the phone played, in order. */
export const felt = Effect.flatMap(HapticLog, Ref.get)

type Stacked = {
  readonly root: { readonly model: () => { readonly stack: ReadonlyArray<{ readonly route: IosRoute }> } | undefined }
}

/** The screen on top of the stack. */
export const topOf = (play: Stacked) => play.root.model()?.stack.at(-1)?.route

/** The pull-to-refresh control of the screen on top. The screens under it keep theirs. */
export const refreshControl = Locator.make("refresh control", (root) =>
  Locator.elements(root)
    .filter((node) => {
      const handlers: unknown = Reflect.get(node, "handlers")
      return typeof handlers === "object" && handlers !== null && "refresh" in handlers
    })
    .slice(-1)
)
