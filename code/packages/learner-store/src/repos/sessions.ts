import { Context, type DateTime, Duration, Effect, Layer, Option, Schema } from "effect"
import { SecureRandom } from "effect/crypto"
import { and, desc, eq, gt, isNull, lt, ne, not, sql } from "drizzle-orm"
import {
  Agent,
  CourseId,
  type CourseState,
  type OpenSession,
  SessionClosed,
  SessionHandle,
  SkillId,
  TokenId
} from "@tutor/domain"
import { type DbError, LearnerDb } from "../db/client.ts"
import { sessions } from "../db/schema.ts"
import { insertsOf, isOneOf } from "../db/statements.ts"
import { nowMs, utc, utcOption } from "../db/time.ts"
import { sessionRow, toOpenSession } from "./projectionRows.ts"

/** Another agent counts as tutoring the course right now if its session was seen this recently. */
export const SESSION_LEASE = Duration.minutes(10)
/** A session idle this long closes itself; a write on it is refused with SessionClosed. */
export const SESSION_STALE_AFTER = Duration.hours(2)

export interface SessionRow {
  readonly session: SessionHandle
  readonly courseId: CourseId
  readonly tokenId: TokenId
  readonly agent: Agent
  readonly startedAt: DateTime.Utc
  readonly lastSeenAt: DateTime.Utc
  readonly endedAt: Option.Option<DateTime.Utc>
  readonly focusNext: Option.Option<SkillId>
  readonly nextStep: Option.Option<string>
}

const decodeAgent = Schema.decodeUnknownSync(Agent)

const toRow = (r: typeof sessions.$inferSelect): SessionRow => ({
  session: SessionHandle.make(r.sessionId),
  courseId: CourseId.make(r.courseId),
  tokenId: TokenId.make(r.tokenId),
  agent: decodeAgent(r.agent),
  startedAt: utc(r.startedAt),
  lastSeenAt: utc(r.lastSeenAt),
  endedAt: utcOption(r.endedAt),
  focusNext: Option.map(Option.fromNullishOr(r.focusNext), (id) => SkillId.make(id)),
  nextStep: Option.fromNullishOr(r.nextStep)
})

/** Tutoring sessions: who opened them, whether they are still live, and the plan each one ended with. */
export class SessionRepo extends Context.Service<
  SessionRepo,
  {
    /** Opens a session, and says which other agent, if any, holds a live session on the same course. */
    readonly open: (input: {
      readonly courseId: CourseId
      readonly tokenId: TokenId
      readonly agent: Agent
    }) => Effect.Effect<{ readonly session: SessionHandle; readonly otherAgent: Option.Option<Agent> }, DbError>
    /** Renews a live session's lease; refuses an ended or stale one. */
    readonly touch: (session: SessionHandle) => Effect.Effect<SessionRow, DbError | SessionClosed>
    readonly end: (input: {
      readonly session: SessionHandle
      readonly focusNext: SkillId | null
      readonly nextStep: string | null
    }) => Effect.Effect<SessionRow, DbError | SessionClosed>
    /** Closes every session idle past {@link SESSION_STALE_AFTER}; returns how many. */
    readonly closeStale: Effect.Effect<number, DbError>
    readonly latest: (courseId: CourseId) => Effect.Effect<Option.Option<SessionRow>, DbError>
    /**
     * Brings a course's rows in step with the log. `open` is every session of the course the log has started and not
     * ended: live ones are written as they stand, and a row the log has ended closes with the plan the course now has.
     * One idle past {@link SESSION_STALE_AFTER} is left to `closeStale`.
     */
    readonly sync: (course: CourseState, open: ReadonlyArray<OpenSession>) => Effect.Effect<void, DbError>
    /** Every session not closed yet. */
    readonly allOpen: Effect.Effect<ReadonlyArray<OpenSession>, DbError>
  }
>()("@tutor/learner-store/repos/sessions/SessionRepo") {
  static readonly layer = Layer.effect(
    SessionRepo,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb
      const random = yield* SecureRandom.SecureRandom

      const open = Effect.fn("SessionRepo.open")(function* (input: {
        readonly courseId: CourseId
        readonly tokenId: TokenId
        readonly agent: Agent
      }) {
        const now = yield* nowMs
        const others = yield* db
          .select({ agent: sessions.agent })
          .from(sessions)
          .where(
            and(
              eq(sessions.courseId, input.courseId),
              isNull(sessions.endedAt),
              ne(sessions.tokenId, input.tokenId),
              gt(sessions.lastSeenAt, now - Duration.toMillis(SESSION_LEASE))
            )
          )
          .orderBy(desc(sessions.lastSeenAt))
          .limit(1)
        const session = SessionHandle.make(`s_${yield* random.uuidV4()}`)
        yield* db.insert(sessions).values({
          sessionId: session,
          courseId: input.courseId,
          tokenId: input.tokenId,
          agent: input.agent,
          startedAt: now,
          lastSeenAt: now
        })
        return { session, otherAgent: Option.map(Option.fromNullishOr(others[0]), (o) => decodeAgent(o.agent)) }
      })

      const find = (session: SessionHandle) =>
        db
          .select()
          .from(sessions)
          .where(eq(sessions.sessionId, session))
          .limit(1)
          .pipe(Effect.map((rows) => Option.fromNullishOr(rows[0])))

      /** The open row, renewed; a stale one is closed at its last activity and refused. */
      const live = Effect.fnUntraced(function* (session: SessionHandle, now: number) {
        const found = yield* find(session)
        if (Option.isNone(found) || found.value.endedAt !== null) return yield* new SessionClosed({ session })
        const row = found.value
        if (row.lastSeenAt < now - Duration.toMillis(SESSION_STALE_AFTER)) {
          yield* db.update(sessions).set({ endedAt: row.lastSeenAt }).where(eq(sessions.sessionId, session))
          return yield* new SessionClosed({ session })
        }
        return row
      })

      const touch = Effect.fn("SessionRepo.touch")(function* (session: SessionHandle) {
        const now = yield* nowMs
        const row = yield* live(session, now)
        yield* db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.sessionId, session))
        return toRow({ ...row, lastSeenAt: now })
      })

      const end = Effect.fn("SessionRepo.end")(function* (input: {
        readonly session: SessionHandle
        readonly focusNext: SkillId | null
        readonly nextStep: string | null
      }) {
        const now = yield* nowMs
        const row = yield* live(input.session, now)
        const ended = { endedAt: now, lastSeenAt: now, focusNext: input.focusNext, nextStep: input.nextStep }
        yield* db.update(sessions).set(ended).where(eq(sessions.sessionId, input.session))
        return toRow({ ...row, ...ended })
      })

      const closeStale = Effect.gen(function* () {
        const cutoff = (yield* nowMs) - Duration.toMillis(SESSION_STALE_AFTER)
        const closed = yield* db
          .update(sessions)
          .set({ endedAt: sessions.lastSeenAt })
          .where(and(isNull(sessions.endedAt), lt(sessions.lastSeenAt, cutoff)))
          .returning({ sessionId: sessions.sessionId })
        return closed.length
      }).pipe(Effect.withSpan("SessionRepo.closeStale"))

      const latest = Effect.fn("SessionRepo.latest")(function* (courseId: CourseId) {
        const rows = yield* db
          .select()
          .from(sessions)
          .where(eq(sessions.courseId, courseId))
          .orderBy(desc(sessions.startedAt), desc(sessions.sessionId))
          .limit(1)
        return Option.map(Option.fromNullishOr(rows[0]), toRow)
      })

      const sync = Effect.fn("SessionRepo.sync")(function* (course: CourseState, opened: ReadonlyArray<OpenSession>) {
        const now = yield* nowMs
        const recent = opened
          .map(sessionRow)
          .filter((r) => r.lastSeenAt >= now - Duration.toMillis(SESSION_STALE_AFTER))
        for (const rows of insertsOf(sessions, recent)) {
          yield* db
            .insert(sessions)
            .values(rows)
            .onConflictDoUpdate({
              target: sessions.sessionId,
              set: {
                client: sql`excluded.client`,
                // A command renews its session's row itself, for more than the log counts as activity.
                lastSeenAt: sql`max(${sessions.lastSeenAt}, excluded.last_seen_at)`,
                endedAt: null
              }
            })
        }
        yield* db
          .update(sessions)
          .set({ endedAt: now, focusNext: course.lastFocusNext, nextStep: course.lastNextStep })
          .where(
            and(
              eq(sessions.courseId, course.courseId),
              isNull(sessions.endedAt),
              not(
                isOneOf(
                  sessions.sessionId,
                  opened.map((s) => s.session)
                )
              )
            )
          )
      })

      const allOpen = db
        .select()
        .from(sessions)
        .where(isNull(sessions.endedAt))
        .pipe(
          Effect.map((rows) => rows.map(toOpenSession)),
          Effect.withSpan("SessionRepo.allOpen")
        )

      return SessionRepo.of({ open, touch, end, closeStale, latest, sync, allOpen })
    })
  )
}
