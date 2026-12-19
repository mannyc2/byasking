import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { query, TestLearner } from "./support.ts"

describe("learner Durable Object migrations", () => {
  it.effect("create the learner's tables, and nothing of the old engine", () =>
    Effect.gen(function* () {
      const tables = yield* query<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\' AND name NOT LIKE 'sqlite%' ORDER BY name"
      )
      expect(tables.map((t) => t.name)).toEqual([
        "credentials",
        "diagrams",
        "enrolments",
        "events",
        "idempotency",
        "jobs",
        "learner",
        "outbox",
        "rate_buckets",
        "sessions",
        "skill_state",
        "transcript_turns"
      ])
      const applied = yield* query<{ name: string }>("SELECT name FROM __drizzle_migrations")
      expect(applied.map((m) => m.name)).toEqual([expect.stringMatching(/^\d{14}_learner$/)])
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("key transcripts on (external session, turn) and outbox rows on their dedupe key", () =>
    Effect.gen(function* () {
      const turnKey = yield* query<{ name: string; pk: number }>(
        "SELECT name, pk FROM pragma_table_info('transcript_turns') WHERE pk > 0 ORDER BY pk"
      )
      expect(turnKey.map((c) => c.name)).toEqual(["external_session_id", "turn_id"])
      const unique = yield* query<{ name: string }>(
        "SELECT il.name FROM pragma_index_list('outbox') il WHERE il.\"unique\" = 1"
      )
      expect(unique.length).toBeGreaterThan(0)
    }).pipe(Effect.provide(TestLearner))
  )

  it.effect("start the learner's one settings row on activation", () =>
    Effect.gen(function* () {
      const rows = yield* query<{ learner_id: string; time_zone: string; nudges_enabled: number }>(
        "SELECT learner_id, time_zone, nudges_enabled FROM learner"
      )
      expect(rows).toEqual([{ learner_id: expect.stringMatching(/^lrn_/), time_zone: "UTC", nudges_enabled: 1 }])
    }).pipe(Effect.provide(TestLearner))
  )
})
