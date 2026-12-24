import { sql } from "drizzle-orm"
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core"
import type { Schema } from "effect"
import type { SkillSeed } from "@tutor/domain"

/**
 * The shared catalogue on D1: what is the same for everyone who takes a course. Nothing about a learner is here but who
 * owns a course, and `course_learners`, which only a learner's own choice writes: not who started a course, who reported
 * one, or how anyone else is doing. Times are epoch milliseconds.
 *
 * A full-text index over `chunks`, `chunks_fts`, is written by hand in its own migration, since Drizzle has no virtual
 * tables. Triggers keep it in step.
 */

const courseId = () =>
  text("course_id")
    .notNull()
    .references(() => courses.courseId, { onDelete: "cascade" })

export const courses = sqliteTable(
  "courses",
  {
    courseId: text("course_id").primaryKey(),
    ownerLearnerId: text("owner_learner_id").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    visibility: text("visibility", { enum: ["private", "link", "public"] }).notNull(),
    latestVersion: integer("latest_version").notNull(),
    rightsConfirmedAt: integer("rights_confirmed_at"),
    createdAt: integer("created_at").notNull(),
    updatedAt: integer("updated_at").notNull()
  },
  (t) => [
    index("courses_public")
      .on(t.createdAt, t.courseId)
      .where(sql`visibility = 'public'`),
    index("courses_owner").on(t.ownerLearnerId)
  ]
)

export const courseVersions = sqliteTable(
  "course_versions",
  {
    courseId: courseId(),
    version: integer("version").notNull(),
    title: text("title").notNull(),
    skills: text("skills_json", { mode: "json" }).$type<ReadonlyArray<SkillSeed>>().notNull(),
    summary: text("summary").notNull(),
    /** Null for a draft. A version with a time here is never written again. */
    publishedAt: integer("published_at")
  },
  (t) => [primaryKey({ columns: [t.courseId, t.version] })]
)

export const sources = sqliteTable(
  "sources",
  {
    sourceId: text("source_id").primaryKey(),
    courseId: courseId(),
    title: text("title").notNull(),
    edition: text("edition").notNull(),
    translator: text("translator").notNull(),
    licence: text("licence").notNull(),
    referenceScheme: text("reference_scheme", { enum: ["stephanus", "bekker", "heading"] }).notNull(),
    includeOriginal: integer("include_original", { mode: "boolean" }).notNull(),
    status: text("status", { enum: ["ingesting", "ready", "failed"] }).notNull(),
    /** Of the text, its original and how it is split: everything the chunks are made from. */
    sha256: text("sha256").notNull(),
    createdAt: integer("created_at").notNull()
  },
  (t) => [uniqueIndex("sources_course_text").on(t.courseId, t.sha256), index("sources_text").on(t.sha256)]
)

/**
 * A text's pieces, stored once however many courses use it: a chunk's id is its text's hash and its place, and every read
 * goes by that. `source_id` and `course_id` say who brought the text in first. They don't cascade, so a text outlives
 * the course it came with for as long as another uses it.
 */
export const chunks = sqliteTable("chunks", {
  chunkId: text("chunk_id").primaryKey(),
  sourceId: text("source_id").notNull(),
  courseId: text("course_id").notNull(),
  seq: integer("seq").notNull(),
  ref: text("ref").notNull(),
  text: text("text").notNull(),
  originalText: text("original_text"),
  embeddingStatus: text("embedding_status", { enum: ["skipped", "embedded", "failed"] }).notNull()
})

/** Totals and nothing else. No column can hold a learner, and no row is about one. */
export const courseCounts = sqliteTable("course_counts", {
  courseId: courseId().primaryKey(),
  enrolledCount: integer("enrolled_count").notNull().default(0),
  activeWeekBucket: integer("active_week_bucket").notNull().default(0),
  activeWeekCount: integer("active_week_count").notNull().default(0),
  finishedCount: integer("finished_count").notNull().default(0)
})

/**
 * The learners who asked to be shown on a course, under the name they typed for it. A row is there from when they ask
 * until they stop, or their account goes. Nobody else who learns the course is here.
 */
export const courseLearners = sqliteTable(
  "course_learners",
  {
    courseId: courseId(),
    learnerId: text("learner_id").notNull(),
    name: text("name").notNull(),
    /** The skill they're on. Null once there's nothing left to teach. */
    skillId: text("skill_id"),
    learnedCount: integer("learned_count").notNull(),
    updatedAt: integer("updated_at").notNull()
  },
  (t) => [
    primaryKey({ columns: [t.courseId, t.learnerId] }),
    index("course_learners_moved").on(t.courseId, t.updatedAt),
    index("course_learners_learner").on(t.learnerId)
  ]
)

export const sharedBeats = sqliteTable(
  "shared_beats",
  {
    /** A hash of the beat itself, so the same one is saved once. */
    beatId: text("beat_id").primaryKey(),
    courseId: courseId(),
    version: integer("version").notNull(),
    skillId: text("skill_id").notNull(),
    title: text("title").notNull(),
    refs: text("refs_json", { mode: "json" }).$type<ReadonlyArray<string>>().notNull(),
    payload: text("payload_json", { mode: "json" }).$type<Schema.Json>().notNull(),
    pinned: integer("pinned", { mode: "boolean" }).notNull(),
    createdAt: integer("created_at").notNull()
  },
  (t) => [index("shared_beats_skill").on(t.courseId, t.skillId)]
)

export const courseReports = sqliteTable(
  "course_reports",
  {
    reportId: text("report_id").primaryKey(),
    courseId: courseId(),
    reason: text("reason", { enum: ["copyright", "harmful", "inaccurate", "spam", "other"] }).notNull(),
    details: text("details").notNull(),
    createdAt: integer("created_at").notNull()
  },
  (t) => [index("course_reports_course").on(t.courseId, t.createdAt)]
)
