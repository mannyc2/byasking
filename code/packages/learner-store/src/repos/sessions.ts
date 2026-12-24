import { Context, Duration, Effect, Layer } from "effect"
import { and, eq, gte, isNull, lt, not, type SQL, sql } from "drizzle-orm"
import type { CourseState, OpenSession } from "@tutor/domain"
import { type DbError, LearnerDb } from "../db/client.ts"
import { sessions } from "../db/schema.ts"
import { insertsOf, isOneOf } from "../db/statements.ts"
import { nowMs } from "../db/time.ts"
import { sessionRow, toOpenSession } from "./projectionRows.ts"

/** A session idle this long is closed, and a write on it is refused with SessionClosed. */
export const SESSION_STALE_AFTER = Duration.hours(2)

const staleBefore = Effect.map(nowMs, (now) => now - Duration.toMillis(SESSION_STALE_AFTER))

/**
 * The rows of sessions still open: not ended, and not idle past {@link SESSION_STALE_AFTER}. Whether a session is open is
 * asked here and nowhere else. The log knows less: a session left idle is never ended there, and what happens on its
 * stage renews the row alone.
 */
export const isOpen: Effect.Effect<SQL | undefined> = Effect.map(staleBefore, (cutoff) =>
  and(isNull(sessions.endedAt), gte(sessions.lastSeenAt, cutoff))
)

/** Tutoring sessions: who opened them, whether they are still live, and the plan each one ended with. */
export class SessionRepo extends Context.Service<
  SessionRepo,
  {
    /** Closes every session idle past {@link SESSION_STALE_AFTER}; returns how many. */
    readonly closeStale: Effect.Effect<number, DbError>
    /**
     * Brings a course's rows in step with the log. `open` is every session of the course the log has started and not
     * ended: live ones are written as they stand, and a row the log has ended closes with the plan the course now has.
     * One idle past {@link SESSION_STALE_AFTER} is left to `closeStale`, and a row once closed stays closed.
     */
    readonly sync: (course: CourseState, open: ReadonlyArray<OpenSession>) => Effect.Effect<void, DbError>
    /** Every session that is open: see {@link isOpen}. */
    readonly allOpen: Effect.Effect<ReadonlyArray<OpenSession>, DbError>
  }
>()("@tutor/learner-store/repos/sessions/SessionRepo") {
  static readonly layer = Layer.effect(
    SessionRepo,
    Effect.gen(function* () {
      const { db } = yield* LearnerDb

      const closeStale = Effect.gen(function* () {
        const closed = yield* db
          .update(sessions)
          .set({ endedAt: sessions.lastSeenAt })
          .where(and(isNull(sessions.endedAt), lt(sessions.lastSeenAt, yield* staleBefore)))
          .returning({ sessionId: sessions.sessionId })
        return closed.length
      }).pipe(Effect.withSpan("SessionRepo.closeStale"))

      const sync = Effect.fn("SessionRepo.sync")(function* (course: CourseState, opened: ReadonlyArray<OpenSession>) {
        const cutoff = yield* staleBefore
        const recent = opened.map(sessionRow).filter((row) => row.lastSeenAt >= cutoff)
        for (const rows of insertsOf(sessions, recent)) {
          yield* db
            .insert(sessions)
            .values(rows)
            .onConflictDoUpdate({
              target: sessions.sessionId,
              set: {
                client: sql`excluded.client`,
                // The stage renews its session's row too, and the log doesn't hear of it.
                lastSeenAt: sql`max(${sessions.lastSeenAt}, excluded.last_seen_at)`
              }
            })
        }
        yield* db
          .update(sessions)
          .set({ endedAt: yield* nowMs, focusNext: course.lastFocusNext, nextStep: course.lastNextStep })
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

      const allOpen = Effect.gen(function* () {
        const rows = yield* db
          .select()
          .from(sessions)
          .where(yield* isOpen)
        return rows.map(toOpenSession)
      }).pipe(Effect.withSpan("SessionRepo.allOpen"))

      return SessionRepo.of({ closeStale, sync, allOpen })
    })
  )
}
