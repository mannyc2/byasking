import { createHash } from "node:crypto"
import { DateTime, Option, Result, Schema } from "effect"
import type { Failure, Input, Output } from "@tutor/capability"
import {
  type giveAnswer,
  type getSession,
  type readAnswer,
  type SessionView,
  type showBeat,
  storeContractByName,
  type createCourse,
  type endSession,
  type getCourse,
  type getDueReviews,
  type getSkillHistory,
  type listCourses,
  type noteMisconception,
  type Principal,
  type recordCheck,
  type requestLevelChange,
  type startSession,
  type StoreContract
} from "@tutor/core"
import {
  AnswerRejected,
  assessRaise,
  Beat,
  BeatId,
  BeatRejected,
  checkAnswer,
  checkBeat,
  NoBeatShowing,
  pickedText,
  CourseId,
  CoursePinned,
  CourseVersion,
  EVENT_SCHEMA_VERSION,
  EventRecord,
  IdempotencyConflict,
  InvalidSkillMap,
  isDue,
  type LearnerProjection,
  Level,
  LevelChangeNotEarned,
  localDay,
  nextSkill,
  normalize,
  PayloadRef,
  project,
  PROJECTION_VERSION,
  READY_LEVEL,
  type ScheduleNext,
  SessionClosed,
  SessionHandle,
  type SkillId,
  type SkillSeed,
  type SkillState,
  skillKey,
  StaleLevel,
  TextRejected,
  TutorEvent,
  UnknownCourse,
  UnknownSkill,
  validateSkillMap
} from "@tutor/domain"
import { checkQuota, defaultLimits, type Limits, take } from "./limits.ts"
import { migrate } from "./migrations.ts"
import type { SqlValue, SyncSql } from "./sql.ts"

export interface EngineOptions {
  readonly schedule: ScheduleNext
  /** Mints session handles. Injected so tests are deterministic. */
  readonly newId: () => string
  readonly limits?: Limits | undefined
}

/** A declared failure, thrown inside the transaction so it rolls back, and caught at the edge. */
class Refusal {
  readonly error: unknown
  constructor(error: unknown) {
    this.error = error
  }
}
const refuse = (error: unknown): never => {
  throw new Refusal(error)
}

const IDEMPOTENCY_MS = 24 * 3_600_000
const LEASE_MS = 10 * 60_000

const encodeEvent = Schema.encodeSync(TutorEvent)
const encodeBeat = Schema.encodeSync(Beat)
const decodeBeat = Schema.decodeUnknownSync(Beat)
const decodeRecord = Schema.decodeUnknownSync(EventRecord)

const canonical = (value: unknown): string =>
  JSON.stringify(value, (_k, v) =>
    v !== null && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
      : v)

const ms = (d: DateTime.Utc) => DateTime.toEpochMillis(d)
const fromMs = (n: SqlValue): DateTime.Utc => DateTime.makeUnsafe(Number(n)) as DateTime.Utc

const validZone = (zone: string): boolean => Option.isSome(DateTime.zoneMakeNamed(zone))

const AGENT_NAMES: Record<string, string> = {
  claude_code: "Claude Code",
  claude_ai: "claude.ai",
  cursor: "Cursor",
  chatgpt: "ChatGPT",
  web: "the web app",
  hosted: "the hosted tutor",
  other: "another agent"
}

/**
 * One learner's store: events, payloads, projections, sessions, idempotency and limits on one SQLite database.
 * The Durable Object holds one of these per learner; tests run it on node:sqlite.
 * Every write is one synchronous transaction: idempotency, limits, decide, append, re-project, record the result.
 */
export class LearnerEngine {
  private records: Array<EventRecord> = []
  private cache: { readonly zone: string; readonly seq: number; readonly projection: LearnerProjection } | null = null
  private readonly limits: Limits
  private readonly sql: SyncSql
  private readonly options: EngineOptions

  constructor(sql: SyncSql, options: EngineOptions) {
    this.sql = sql
    this.options = options
    this.limits = options.limits ?? defaultLimits
    migrate(sql)
    this.records = sql.all("SELECT * FROM events ORDER BY seq").map((row) => this.rowToRecord(row))
  }

  /** Runs one tool call. Returns the contract's output, or one of its declared failures. */
  handle<C extends StoreContract>(
    principal: Principal,
    contract: C,
    input: Input<C>,
    now: DateTime.Utc
  ): Result.Result<Output<C>, Failure<C>> {
    try {
      const run = this.handlers[contract.name] as (p: Principal, i: unknown, now: DateTime.Utc) => unknown
      if (contract.annotations.readOnly) return Result.succeed(run(principal, input, now) as Output<C>)
      return Result.succeed(this.write(principal, contract, input, now, () => run(principal, input, now)) as Output<C>)
    } catch (e) {
      if (e instanceof Refusal) return Result.fail(e.error as Failure<C>)
      throw e
    }
  }

  // ---------------------------------------------------------------- write path

  private write<C extends StoreContract>(
    p: Principal,
    contract: C,
    input: Input<C>,
    now: DateTime.Utc,
    decide: () => unknown
  ): unknown {
    const nowMs = ms(now)
    const key = (input as { readonly eventId: string }).eventId
    const encodedInput = Schema.encodeSync(contract.input as Schema.Codec<unknown, unknown>)(input)
    const argsHash = createHash("sha256").update(`${contract.name}\n${canonical(encodedInput)}`).digest("hex")
    const output = contract.output as Schema.Codec<unknown, unknown>

    const seen = this.sql.all("SELECT tool, args_hash, result, created_at FROM idempotency WHERE key = ?", key)[0]
    if (seen !== undefined && nowMs - Number(seen.created_at) < IDEMPOTENCY_MS) {
      if (seen.args_hash !== argsHash) refuse(new IdempotencyConflict({ key }))
      return Schema.decodeUnknownSync(output)(JSON.parse(String(seen.result)))
    }
    // An event id older than the idempotency window still can't be appended twice.
    if (seen === undefined && this.sql.all("SELECT 1 FROM events WHERE event_id = ? LIMIT 1", key).length > 0) {
      refuse(new IdempotencyConflict({ key }))
    }

    const before = this.records.length
    try {
      return this.sql.transaction(() => {
        this.sql.run("DELETE FROM idempotency WHERE created_at < ?", nowMs - IDEMPOTENCY_MS)
        const limited = take(this.sql, `token:${p.tokenId}`, this.limits.writesPerToken, nowMs) ??
          take(this.sql, "learner", this.limits.writesPerLearner, nowMs)
        if (limited !== null) refuse(limited)

        const result = decide()
        this.sql.run(
          "INSERT INTO idempotency (key, tool, args_hash, result, created_at) VALUES (?, ?, ?, ?, ?) " +
            "ON CONFLICT (key) DO UPDATE SET tool = excluded.tool, args_hash = excluded.args_hash, " +
            "result = excluded.result, created_at = excluded.created_at",
          key,
          contract.name,
          argsHash,
          JSON.stringify(Schema.encodeSync(output)(result)),
          nowMs
        )
        return result
      })
    } catch (e) {
      // The transaction rolled back, so drop any records this call appended in memory.
      this.records.length = before
      this.cache = null
      throw e
    }
  }

  private append(p: Principal, eventId: string, now: DateTime.Utc, events: ReadonlyArray<TutorEvent>): void {
    const used = Number(this.sql.all("SELECT count(*) AS n FROM events")[0]!.n)
    const quota = checkQuota("events", used, events.length, this.limits.maxEvents)
    if (quota !== null) refuse(quota)
    const actor = { client: p.client, tokenId: p.tokenId, agent: p.agent }
    events.forEach((event, part) => {
      const row = this.sql.all(
        "INSERT INTO events (event_id, part, schema_version, occurred_at, recorded_at, actor, type, data) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING *",
        eventId,
        part,
        EVENT_SCHEMA_VERSION,
        ms(now),
        ms(now),
        JSON.stringify(actor),
        event._tag,
        JSON.stringify(encodeEvent(event))
      )[0]!
      this.records.push(this.rowToRecord(row))
    })
    this.cache = null
  }

  private payload(field: string, text: string, max: number, now: DateTime.Utc): PayloadRef {
    const normalized = normalize(text, { field, max })
    if (Result.isFailure(normalized)) {
      const problem = normalized.failure
      refuse(
        new TextRejected({
          field,
          reason: problem._tag === "TooLong"
            ? `longer than ${problem.max} characters`
            : `it contains ${problem.what === "url" ? "a link" : problem.what === "image" ? "an image" : "markup"}`
        })
      )
    }
    const { flagged, text: clean } = (normalized as Result.Success<{ text: string; flagged: boolean }, never>).success
    const row = this.sql.all(
      "INSERT INTO payloads (field, text, flagged, created_at) VALUES (?, ?, ?, ?) RETURNING id",
      field,
      clean,
      flagged ? 1 : 0,
      ms(now)
    )[0]!
    return PayloadRef.make(Number(row.id))
  }

  /** Writes the projection tables for one course from the in-memory fold. */
  private persistProjection(p: Principal, courseId: CourseId): void {
    const proj = this.projection(p.timeZone)
    const course = proj.courses.get(courseId)
    if (course === undefined) return
    for (const skillId of course.skillOrder) {
      const s = proj.skills.get(skillKey(courseId, skillId))!
      this.sql.run(
        "INSERT INTO skill_state (course_id, skill_id, name, prerequisites, level, card, due_at, last_evidence_at, " +
          "version, projection_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (course_id, skill_id) DO " +
          "UPDATE SET name = excluded.name, prerequisites = excluded.prerequisites, level = excluded.level, " +
          "card = excluded.card, due_at = excluded.due_at, last_evidence_at = excluded.last_evidence_at, " +
          "version = excluded.version, projection_version = excluded.projection_version",
        courseId,
        skillId,
        s.name,
        JSON.stringify(s.prerequisites),
        s.level,
        JSON.stringify({ ...s.card, due: s.card.due === null ? null : ms(s.card.due) }),
        s.card.due === null ? null : ms(s.card.due),
        s.lastEvidenceAt === null ? null : ms(s.lastEvidenceAt),
        s.version,
        PROJECTION_VERSION
      )
    }
  }

  // ---------------------------------------------------------------- reads of the projection

  private rowToRecord(row: Readonly<Record<string, SqlValue>>): EventRecord {
    return decodeRecord({
      seq: Number(row.seq),
      eventId: row.event_id,
      schemaVersion: Number(row.schema_version),
      occurredAt: Number(row.occurred_at),
      recordedAt: Number(row.recorded_at),
      actor: JSON.parse(String(row.actor)),
      event: JSON.parse(String(row.data))
    })
  }

  private projection(zone: string): LearnerProjection {
    const seq = this.records.length === 0 ? 0 : this.records[this.records.length - 1]!.seq
    if (this.cache !== null && this.cache.zone === zone && this.cache.seq === seq) return this.cache.projection
    const projection = project(this.records, { schedule: this.options.schedule, defaultTimeZone: zone })
    this.cache = { zone, seq, projection }
    return projection
  }

  private course(p: Principal, courseId: CourseId) {
    const proj = this.projection(p.timeZone)
    const course = proj.courses.get(courseId)
    if (course === undefined) return refuse(new UnknownCourse({ courseId }))
    const skills = course.skillOrder.map((id) => proj.skills.get(skillKey(courseId, id))!)
    return { proj, course, skills }
  }

  private skill(p: Principal, courseId: CourseId, skillId: SkillId): SkillState {
    const s = this.projection(p.timeZone).skills.get(skillKey(courseId, skillId))
    return s ?? refuse(new UnknownSkill({ skillId }))
  }

  private openSession(session: string, now: DateTime.Utc): { readonly courseId: CourseId } {
    const row = this.sql.all("SELECT course_id, ended_at FROM sessions WHERE session_id = ?", session)[0]
    if (row === undefined || row.ended_at !== null) return refuse(new SessionClosed({ session }))
    this.sql.run("UPDATE sessions SET last_seen_at = ? WHERE session_id = ?", ms(now), session)
    return { courseId: CourseId.make(String(row.course_id)) }
  }

  private next(proj: LearnerProjection, courseId: CourseId) {
    const s = nextSkill(proj, courseId)
    return s === null ? null : { skillId: s.skillId, name: s.name, level: s.level }
  }

  private due(p: Principal, now: DateTime.Utc, courseId: CourseId | null, limit: number) {
    const proj = this.projection(p.timeZone)
    const today = localDay(now, p.timeZone)
    const all = [...proj.skills.values()]
      .filter((s) => (courseId === null || s.courseId === courseId) && s.card.due !== null)
      .sort((a, b) => ms(a.card.due!) - ms(b.card.due!))
    const view = (s: SkillState) => ({
      courseId: s.courseId,
      skillId: s.skillId,
      name: s.name,
      level: s.level,
      dueAt: s.card.due!
    })
    const dueNow = all.filter((s) => isDue(s, now))
    const later = all.filter((s) => !isDue(s, now) && localDay(s.card.due!, p.timeZone) === today)
    return { dueNow: dueNow.slice(0, limit).map(view), dueLaterToday: later.slice(0, limit).map(view) }
  }

  private text(ref: PayloadRef): string {
    const row = this.sql.all("SELECT text FROM payloads WHERE id = ?", ref)[0]
    return row === undefined ? "(forgotten)" : String(row.text)
  }

  // ---------------------------------------------------------------- beats

  /** The seq of the last event in the log, or 0 for an empty one. */
  lastSeq(): number {
    return this.records.length === 0 ? 0 : this.records[this.records.length - 1]!.seq
  }

  private beatBody(beatId: string): Beat {
    const row = this.sql.all("SELECT body FROM beats WHERE beat_id = ?", beatId)[0]!
    return decodeBeat(JSON.parse(String(row.body)))
  }

  /** The answer to one showing of a beat: the AnswerGiven after it, in the same session. */
  private answerTo(session: string, beatId: string, shownSeq: number, beat: Beat) {
    for (const r of this.records) {
      const e = r.event
      if (r.seq > shownSeq && e._tag === "AnswerGiven" && e.session === session && e.beatId === beatId) {
        return {
          text: e.text === null ? null : this.text(e.text),
          picked: e.picked,
          pickedText: pickedText(beat, e.picked),
          at: r.occurredAt
        }
      }
    }
    return null
  }

  /** The beat showing now in a session: the last one shown. */
  private showing(session: string) {
    const row = this.sql.all(
      "SELECT seq, beat_id, skill_id, shown_at FROM beats_shown WHERE session_id = ? ORDER BY seq DESC LIMIT 1",
      session
    )[0]
    return row === undefined
      ? null
      : { seq: Number(row.seq), beatId: BeatId.make(String(row.beat_id)), skillId: String(row.skill_id) }
  }

  // ---------------------------------------------------------------- one handler per tool

  private readonly handlers: { readonly [K in StoreContract["name"]]: (p: Principal, input: any, now: DateTime.Utc) => any } = {
    list_courses: (p: Principal, _input: Input<typeof listCourses>, now: DateTime.Utc): Output<typeof listCourses> => {
      const proj = this.projection(p.timeZone)
      return {
        courses: [...proj.courses.values()].map((c) => {
          const skills = c.skillOrder.map((id) => proj.skills.get(skillKey(c.courseId, id))!)
          return {
            courseId: c.courseId,
            title: c.title,
            version: c.version,
            skills: skills.length,
            due: skills.filter((s) => isDue(s, now)).length,
            nextSkill: this.next(proj, c.courseId)
          }
        })
      }
    },

    get_course: (p: Principal, input: Input<typeof getCourse>): Output<typeof getCourse> => {
      const { course, proj, skills } = this.course(p, input.courseId)
      return {
        courseId: course.courseId,
        title: course.title,
        version: course.version,
        skills: skills.map((s) => ({
          skillId: s.skillId,
          name: s.name,
          prerequisites: s.prerequisites,
          level: s.level,
          dueAt: s.card.due,
          misconceptions: s.misconceptions
        })),
        nextSkill: this.next(proj, course.courseId)
      }
    },

    get_due_reviews: (p: Principal, input: Input<typeof getDueReviews>, now: DateTime.Utc): Output<typeof getDueReviews> => {
      const courseId = input.courseId ?? null
      if (courseId !== null) this.course(p, courseId)
      return this.due(p, now, courseId, input.limit ?? 20)
    },

    get_skill_history: (p: Principal, input: Input<typeof getSkillHistory>): Output<typeof getSkillHistory> => {
      this.course(p, input.courseId)
      this.skill(p, input.courseId, input.skillId)
      const limit = input.limit ?? 20
      const before = input.before ?? Number.MAX_SAFE_INTEGER
      const voided = new Set(
        this.records.flatMap((r) => (r.event._tag === "CheckVoided" ? [r.event.checkId as string] : []))
      )
      const mine = this.records.filter((r) =>
        "courseId" in r.event && r.event.courseId === input.courseId && "skillId" in r.event &&
        r.event.skillId === input.skillId
      )
      const checks = mine.filter((r) => r.event._tag === "CheckRecorded" && r.seq < before).reverse()
      const page = checks.slice(0, limit)
      return {
        checks: page.map((r) => {
          const e = r.event as Extract<TutorEvent, { _tag: "CheckRecorded" }>
          return {
            checkId: e.checkId,
            at: r.occurredAt,
            kind: e.kind,
            outcome: e.outcome,
            prompted: e.prompted,
            hintCount: e.hintCount,
            question: this.text(e.question),
            answer: this.text(e.answer),
            voided: voided.has(e.checkId)
          }
        }),
        levelChanges: mine.flatMap((r) =>
          r.event._tag === "LevelChanged"
            ? [{ at: r.occurredAt, from: r.event.from, to: r.event.to, reason: r.event.reason }]
            : []
        ).reverse(),
        nextBefore: checks.length > limit ? page[page.length - 1]!.seq : null
      }
    },

    create_course: (p: Principal, input: Input<typeof createCourse>, now: DateTime.Utc): Output<typeof createCourse> => {
      const proj = this.projection(p.timeZone)
      const existing = proj.courses.get(input.courseId)
      if (existing !== undefined) refuse(new CoursePinned({ courseId: input.courseId, pinned: existing.version }))
      const normalizedTitle = normalize(input.title, { field: "title", max: 120 })
      if (Result.isFailure(normalizedTitle)) refuse(new TextRejected({ field: "title", reason: "it isn't plain text" }))
      const title = (normalizedTitle as unknown as Result.Success<{ readonly text: string }, never>).success.text
      const skills: Array<SkillSeed> = input.skills.map((s, i) => {
        const name = normalize(s.name, { field: `skills[${i}].name`, max: 120 })
        if (Result.isFailure(name)) {
          return refuse(new TextRejected({ field: `skills[${i}].name`, reason: "it isn't plain text" }))
        }
        return { id: s.id, name: name.success.text, prerequisites: s.prerequisites }
      })
      const problems = validateSkillMap(skills)
      if (problems.length > 0) refuse(new InvalidSkillMap({ problems }))
      const enrolments = checkQuota("enrolments", proj.courses.size, 1, this.limits.maxEnrolments)
      if (enrolments !== null) refuse(enrolments)
      const skillQuota = checkQuota("skills", proj.skills.size, skills.length, this.limits.maxSkills)
      if (skillQuota !== null) refuse(skillQuota)

      const version = CourseVersion.make(1)
      const zero = Level.make(0)
      this.append(p, input.eventId, now, [
        { _tag: "Enrolled", courseId: input.courseId, title, version, skills },
        ...input.skills.flatMap((s): Array<TutorEvent> =>
          s.placement !== undefined && s.placement > 0
            ? [{ _tag: "LevelChanged", courseId: input.courseId, skillId: s.id, from: zero, to: s.placement, reason: "placement" }]
            : []
        )
      ])
      this.sql.run(
        "INSERT INTO enrolments (course_id, title, version, enrolled_at) VALUES (?, ?, ?, ?)",
        input.courseId,
        title,
        version,
        ms(now)
      )
      this.persistProjection(p, input.courseId)
      return { courseId: input.courseId, version, nextSkill: this.next(this.projection(p.timeZone), input.courseId) }
    },

    start_session: (p: Principal, input: Input<typeof startSession>, now: DateTime.Utc): Output<typeof startSession> => {
      const { proj, skills } = this.course(p, input.courseId)
      const other = this.sql.all(
        "SELECT agent FROM sessions WHERE course_id = ? AND ended_at IS NULL AND token_id != ? AND last_seen_at > ? " +
          "ORDER BY last_seen_at DESC LIMIT 1",
        input.courseId,
        p.tokenId,
        ms(now) - LEASE_MS
      )[0]
      const sessionId = SessionHandle.make(`s_${this.options.newId()}`)
      this.sql.run(
        "INSERT INTO sessions (session_id, course_id, token_id, agent, started_at, last_seen_at) VALUES (?, ?, ?, ?, ?, ?)",
        sessionId,
        input.courseId,
        p.tokenId,
        p.agent,
        ms(now),
        ms(now)
      )
      this.append(p, input.eventId, now, [{ _tag: "SessionStarted", session: sessionId, courseId: input.courseId }])
      return {
        sessionId,
        dueReviews: this.due(p, now, input.courseId, 20).dueNow,
        focus: this.next(proj, input.courseId),
        openMisconceptions: skills
          .filter((s) => s.level < READY_LEVEL)
          .flatMap((s) => s.misconceptions.map((code) => ({ skillId: s.skillId, code }))),
        otherAgent: other === undefined
          ? null
          : `${AGENT_NAMES[String(other.agent)] ?? "Another agent"} is tutoring this course right now.`
      }
    },

    record_check: (p: Principal, input: Input<typeof recordCheck>, now: DateTime.Utc): Output<typeof recordCheck> => {
      const { courseId } = this.openSession(input.sessionId, now)
      this.skill(p, courseId, input.skillId)
      const zone = input.timeZone ?? null
      if (zone !== null && !validZone(zone)) {
        refuse(new TextRejected({ field: "timeZone", reason: "it isn't an IANA time zone such as Europe/Paris" }))
      }
      const question = this.payload("question", input.question, 200, now)
      const answer = this.payload("answerSummary", input.answerSummary, 200, now)
      this.append(p, input.eventId, now, [{
        _tag: "CheckRecorded",
        checkId: input.eventId,
        session: input.sessionId,
        courseId,
        skillId: input.skillId,
        kind: input.kind,
        outcome: input.outcome,
        prompted: input.prompted,
        hintCount: input.hintCount,
        confidence: input.confidence ?? null,
        targetLevel: input.targetLevel,
        timeZone: zone,
        question,
        answer
      }])
      this.persistProjection(p, courseId)
      const after = this.skill(p, courseId, input.skillId)
      const decision = assessRaise(after, localDay(now, zone ?? p.timeZone))
      return {
        level: after.level,
        dueAt: after.card.due,
        raiseEligible: decision._tag === "Allowed",
        missing: decision._tag === "Refused" ? decision.missing : []
      }
    },

    request_level_change: (
      p: Principal,
      input: Input<typeof requestLevelChange>,
      now: DateTime.Utc
    ): Output<typeof requestLevelChange> => {
      const { courseId } = this.openSession(input.sessionId, now)
      const s = this.skill(p, courseId, input.skillId)
      if (s.level !== input.expectedLevel) refuse(new StaleLevel({ skillId: input.skillId, current: s.level }))
      if (input.to > s.level) {
        if (input.to > s.level + 1) {
          refuse(new LevelChangeNotEarned({ skillId: input.skillId, missing: [`one level at a time: ask for ${s.level + 1}`] }))
        }
        const decision = assessRaise(s, localDay(now, p.timeZone))
        if (decision._tag === "Refused") refuse(new LevelChangeNotEarned({ skillId: input.skillId, missing: decision.missing }))
      }
      if (input.to !== s.level) {
        this.append(p, input.eventId, now, [{
          _tag: "LevelChanged",
          courseId,
          skillId: input.skillId,
          from: s.level,
          to: input.to,
          reason: "requested"
        }])
        this.persistProjection(p, courseId)
      }
      const after = this.skill(p, courseId, input.skillId)
      return { level: after.level, dueAt: after.card.due, nextSkill: this.next(this.projection(p.timeZone), courseId) }
    },

    note_misconception: (
      p: Principal,
      input: Input<typeof noteMisconception>,
      now: DateTime.Utc
    ): Output<typeof noteMisconception> => {
      const { courseId } = this.openSession(input.sessionId, now)
      this.skill(p, courseId, input.skillId)
      const text = this.payload("text", input.text, 280, now)
      this.append(p, input.eventId, now, [{
        _tag: "MisconceptionNoted",
        courseId,
        skillId: input.skillId,
        code: input.code,
        text
      }])
      this.persistProjection(p, courseId)
      return { misconceptions: this.skill(p, courseId, input.skillId).misconceptions }
    },

    show_beat: (p: Principal, input: Input<typeof showBeat>, now: DateTime.Utc): Output<typeof showBeat> => {
      const { courseId } = this.openSession(input.sessionId, now)
      const { skills } = this.course(p, courseId)
      const checked = checkBeat(input.beat, new Set(skills.map((s) => s.skillId as string)))
      if (Result.isFailure(checked)) return refuse(new BeatRejected({ problems: [...checked.failure] }))
      const beat = checked.success
      const body = JSON.stringify(encodeBeat(beat))
      const beatId = BeatId.make(`b_${createHash("sha256").update(canonical(JSON.parse(body))).digest("hex")}`)
      const stored = this.sql.all("SELECT 1 FROM beats WHERE beat_id = ?", beatId).length > 0
      if (!stored) {
        const used = Number(this.sql.all("SELECT count(*) AS n FROM beats")[0]!.n)
        const quota = checkQuota("beats", used, 1, this.limits.maxBeats ?? 20_000)
        if (quota !== null) refuse(quota)
        this.sql.run("INSERT INTO beats (beat_id, body, created_at) VALUES (?, ?, ?)", beatId, body, ms(now))
      }
      this.append(p, input.eventId, now, [{
        _tag: "BeatShown",
        beatId,
        session: input.sessionId,
        courseId,
        skillId: beat.skillId
      }])
      this.sql.run(
        "INSERT INTO beats_shown (seq, beat_id, session_id, course_id, skill_id, shown_at) VALUES (?, ?, ?, ?, ?, ?)",
        this.lastSeq(),
        beatId,
        input.sessionId,
        courseId,
        beat.skillId,
        ms(now)
      )
      return { beatId, sessionPath: `/session/${encodeURIComponent(courseId)}` }
    },

    read_answer: (_p: Principal, input: Input<typeof readAnswer>): Output<typeof readAnswer> => {
      const row = this.sql.all("SELECT ended_at FROM sessions WHERE session_id = ?", input.sessionId)[0]
      if (row === undefined) return refuse(new SessionClosed({ session: input.sessionId }))
      const shown = this.sql.all(
        "SELECT seq FROM beats_shown WHERE session_id = ? AND beat_id = ? ORDER BY seq DESC LIMIT 1",
        input.sessionId,
        input.beatId
      )[0]
      if (shown === undefined) return refuse(new NoBeatShowing({ beatId: input.beatId }))
      const answer = this.answerTo(input.sessionId, input.beatId, Number(shown.seq), this.beatBody(input.beatId))
      return { status: answer === null ? "waiting" : "answered", answer }
    },

    get_session: (p: Principal, input: Input<typeof getSession>): Output<typeof getSession> => {
      const { course } = this.course(p, input.courseId)
      const row = this.sql.all(
        "SELECT session_id, agent, started_at, ended_at FROM sessions WHERE course_id = ? " +
          "ORDER BY started_at DESC, rowid DESC LIMIT 1",
        input.courseId
      )[0]
      const view: SessionView = {
        courseId: course.courseId,
        title: course.title,
        seq: this.lastSeq(),
        session: row === undefined ? null : {
          sessionId: SessionHandle.make(String(row.session_id)),
          agent: AGENT_NAMES[String(row.agent)] ?? "another agent",
          startedAt: fromMs(row.started_at!),
          ended: row.ended_at !== null
        },
        beats: row === undefined ? [] : this.sql.all(
          "SELECT seq, beat_id, shown_at FROM beats_shown WHERE session_id = ? ORDER BY seq",
          row.session_id!
        ).map((b) => {
          const beat = this.beatBody(String(b.beat_id))
          return {
            beatId: BeatId.make(String(b.beat_id)),
            shownAt: fromMs(b.shown_at!),
            beat,
            answer: this.answerTo(String(row.session_id), String(b.beat_id), Number(b.seq), beat)
          }
        })
      }
      return view
    },

    give_answer: (p: Principal, input: Input<typeof giveAnswer>, now: DateTime.Utc): Output<typeof giveAnswer> => {
      this.course(p, input.courseId)
      const row = this.sql.all(
        "SELECT session_id FROM sessions WHERE course_id = ? AND ended_at IS NULL ORDER BY started_at DESC, rowid DESC LIMIT 1",
        input.courseId
      )[0]
      const session = row === undefined ? null : SessionHandle.make(String(row.session_id))
      const showing = session === null ? null : this.showing(session)
      if (session === null || showing === null || showing.beatId !== input.beatId) {
        return refuse(new NoBeatShowing({ beatId: input.beatId }))
      }
      const beat = this.beatBody(input.beatId)
      if (this.answerTo(session, input.beatId, showing.seq, beat) !== null) {
        return refuse(new AnswerRejected({ reason: "This question already has your answer" }))
      }
      const checked = checkAnswer(beat, { text: input.text, picked: input.picked })
      if (Result.isFailure(checked)) return refuse(new AnswerRejected({ reason: checked.failure }))
      const text = checked.success.text === null ? null : this.payload("answer", checked.success.text, 500, now)
      this.append(p, input.eventId, now, [{
        _tag: "AnswerGiven",
        beatId: input.beatId,
        session,
        courseId: input.courseId,
        skillId: beat.skillId,
        text,
        picked: checked.success.picked
      }])
      return { at: now }
    },

    end_session: (p: Principal, input: Input<typeof endSession>, now: DateTime.Utc): Output<typeof endSession> => {
      const { courseId } = this.openSession(input.sessionId, now)
      const summary = this.payload("summary", input.summary, 1500, now)
      this.append(p, input.eventId, now, [{ _tag: "SessionEnded", session: input.sessionId, courseId, summary }])
      this.sql.run("UPDATE sessions SET ended_at = ? WHERE session_id = ?", ms(now), input.sessionId)
      const { skills } = this.course(p, courseId)
      const future = skills
        .filter((s) => s.card.due !== null && !isDue(s, now))
        .map((s) => s.card.due!)
        .sort((a, b) => ms(a) - ms(b))
      return { dueReviews: skills.filter((s) => isDue(s, now)).length, nextDueAt: future[0] ?? null }
    }
  }

  /** For tests and the export: the decoded event log. */
  events(): ReadonlyArray<EventRecord> {
    return this.records
  }
}

export const lookupContract = (name: string): StoreContract | undefined => storeContractByName.get(name)
export { fromMs }
