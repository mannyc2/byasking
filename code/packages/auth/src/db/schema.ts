import { sql } from "drizzle-orm"
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core"

/**
 * The global D1 database is a cold/warm directory only: which learner a user is, where their data lives, when their
 * object next needs waking, and who has been deleted. Better Auth keeps its own tables in the same database and
 * migrates them itself. Tokens, time zones and every piece of learning data live in the learner's Durable Object.
 * Times are epoch milliseconds.
 */

const jurisdiction = () => text("jurisdiction", { enum: ["g", "e"] }).notNull()

export const learners = sqliteTable(
  "learners",
  {
    learnerId: text("learner_id").primaryKey(),
    userId: text("user_id").notNull().unique(),
    jurisdiction: jurisdiction(),
    status: text("status", { enum: ["active", "deleting"] })
      .notNull()
      .default("active"),
    createdAt: integer("created_at").notNull(),
    deleteAfter: integer("delete_after")
  },
  (t) => [
    // Only learners waiting out their deletion grace have a delete_after, so the purge scan reads a small index.
    index("learners_delete_after")
      .on(t.deleteAfter)
      .where(sql`delete_after IS NOT NULL`)
  ]
)

export const learnerAlarms = sqliteTable(
  "learner_alarms",
  {
    learnerId: text("learner_id")
      .primaryKey()
      .references(() => learners.learnerId, { onDelete: "cascade" }),
    jurisdiction: jurisdiction(),
    nextAt: integer("next_at").notNull(),
    reason: text("reason", { enum: ["review_due", "outbox", "purge"] }).notNull(),
    updatedAt: integer("updated_at").notNull()
  },
  (t) => [index("learner_alarms_due").on(t.nextAt, t.learnerId, t.jurisdiction)]
)

export const tombstones = sqliteTable("tombstones", {
  learnerId: text("learner_id").primaryKey(),
  jurisdiction: jurisdiction(),
  deletedAt: integer("deleted_at").notNull(),
  purgeAfter: integer("purge_after").notNull()
})
