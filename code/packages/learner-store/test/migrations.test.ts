import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { DatabaseSync } from "node:sqlite"
import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { LEARNER_MIGRATIONS_DIR } from "../src/db/memory.ts"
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
        "grade_corrections",
        "idempotency",
        "jobs",
        "learner",
        "learner_secrets",
        "outbox",
        "rate_buckets",
        "sessions",
        "skill_state",
        // The stage's own tables: BeatsRepo makes them when the object wakes, not the migrations.
        "stage_answers",
        "stage_beats",
        "stage_own_nodes",
        "stage_steers",
        "transcript_turns"
      ])
      const applied = yield* query<{ name: string }>("SELECT name FROM __drizzle_migrations")
      expect(applied.map((m) => m.name)).toEqual([
        expect.stringMatching(/^\d{14}_learner$/),
        expect.stringMatching(/^\d{14}_read_model$/),
        expect.stringMatching(/^\d{14}_account$/)
      ])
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
      expect(rows).toEqual([{ learner_id: expect.stringMatching(/^lrn_/), time_zone: "UTC", nudges_enabled: 0 }])
    }).pipe(Effect.provide(TestLearner))
  )

  it("keep an existing learner's settings, count their transcripts, and turn nudges off", () => {
    const db = new DatabaseSync(":memory:")
    const [first, ...later] = readdirSync(LEARNER_MIGRATIONS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => readFileSync(join(LEARNER_MIGRATIONS_DIR, entry.name, "migration.sql"), "utf8"))
    db.exec(first ?? "")
    db.exec(`
      INSERT INTO learner (id, learner_id, time_zone, nudges_enabled, event_count, created_at)
        VALUES (1, 'lrn_old', 'Europe/Paris', 1, 7, 5);
      INSERT INTO transcript_turns (turn_id, external_session_id, role, text, source, occurred_at)
        VALUES ('t1', 'conv', 'learner', 'café', 'hook', 1), ('t2', 'conv', 'tutor', 'oui', 'hook', 2);
    `)
    for (const sql of later) db.exec(sql)
    expect(
      db
        .prepare("SELECT * FROM learner")
        .all()
        .map((row) => ({ ...row }))
    ).toEqual([
      {
        id: 1,
        learner_id: "lrn_old",
        time_zone: "Europe/Paris",
        // Never set: the tables are rebuilt from the log when the object next wakes.
        projection_version: 0,
        nudges_enabled: 0,
        nudge_time: "08:30",
        appearance: null,
        event_count: 7,
        enrolment_count: 0,
        skill_count: 0,
        turn_count: 2,
        turn_bytes: 8,
        created_at: 5
      }
    ])
  })
})
