import { DateTime, Effect } from "effect"
import { and, asc, desc, eq, max, min, sql } from "drizzle-orm"
import { Digest } from "effect/crypto"
import { CourseId, CourseVersion, SkillId } from "@tutor/domain"
import type { SavedBeat } from "@tutor/core/capabilities/corpus"
import { isShared, rangeText, UnknownPassage, UnknownSource } from "@tutor/core/ports/CorpusSearch"
import type { CourseStore, Viewer } from "@tutor/core/ports/CourseStore"
import { holds, inReadingOrder, ofText, textKeyOf, unitsOf } from "../db/chunks.ts"
import type { CourseDb } from "../db/client.ts"
import { chunks, sharedBeats, sources } from "../db/schema.ts"
import { sourceView } from "../ingest.ts"
import { open, openOwn } from "./access.ts"

type Port = CourseStore["Service"]
type Input<K extends keyof Port> = Parameters<Port[K]>[0]

const beatView = (row: typeof sharedBeats.$inferSelect): SavedBeat => ({
  beatId: row.beatId,
  courseId: CourseId.make(row.courseId),
  version: CourseVersion.make(row.version),
  skillId: SkillId.make(row.skillId),
  title: row.title,
  refs: row.refs,
  payload: row.payload,
  pinned: row.pinned,
  createdAt: DateTime.makeUnsafe(row.createdAt)
})

/** A course's texts, and the beats made from them. */
export const textRepo = (courseDb: CourseDb["Service"], digest: Digest.Digest["Service"]) => {
  const { db } = courseDb

  /** The sources a reader may see: the owner's all, and everyone else the ready ones the last publish covered. */
  const sourcesFor = Effect.fnUntraced(function* (seen: { readonly courseId: CourseId; readonly viewer: Viewer }) {
    const { latest, mine } = yield* open(courseDb, seen)
    const rows = yield* db
      .select()
      .from(sources)
      .where(eq(sources.courseId, seen.courseId))
      .orderBy(asc(sources.createdAt), asc(sources.sourceId))
    return rows
      .map((row) => ({ source: sourceView(row), textKey: textKeyOf(row.sha256) }))
      .filter(({ source }) => mine || isShared(source, latest.publishedAt))
  })

  const listSources = Effect.fn("CourseStore.listSources")(function* (seen: Input<"listSources">) {
    return (yield* sourcesFor(seen)).map(({ source }) => source)
  })

  const findSource = Effect.fnUntraced(function* ({ sourceId, ...seen }: Input<"readSource">) {
    const found = (yield* sourcesFor(seen)).find(({ source }) => source.sourceId === sourceId)
    return found ?? (yield* new UnknownSource({ sourceId }))
  })

  const readSource = Effect.fn("CourseStore.readSource")(function* (input: Input<"readSource">) {
    const { source, textKey } = yield* findSource(input)
    // A source still coming in, or one that failed, has nothing that can be relied on.
    if (source.status !== "ready") return { source, units: [] }
    const rows = yield* db.select().from(chunks).where(ofText(textKey)).orderBy(inReadingOrder)
    return { source, units: unitsOf(rows) }
  })

  const getPassage = Effect.fn("CourseStore.getPassage")(function* ({ from, to, ...asked }: Input<"getPassage">) {
    const { sourceId } = asked
    const { source, textKey } = yield* findSource(asked)
    const first = db
      .select({ id: min(chunks.chunkId) })
      .from(chunks)
      .where(and(ofText(textKey), holds(from)))
    const last = db
      .select({ id: max(chunks.chunkId) })
      .from(chunks)
      .where(and(ofText(textKey), holds(to)))
    const rows =
      // A source still coming in, or one that failed, has nothing that can be relied on.
      source.status === "ready"
        ? yield* db
            .select()
            .from(chunks)
            .where(sql`${chunks.chunkId} BETWEEN (${first}) AND (${last})`)
            .orderBy(inReadingOrder)
        : []
    if (rows.length === 0) return yield* new UnknownPassage({ sourceId, ref: rangeText({ from, to }) })
    return { source, units: unitsOf(rows) }
  })

  const saveBeat = Effect.fn("CourseStore.saveBeat")(function* ({ courseId, owner, ...beat }: Input<"saveBeat">) {
    const { version } = (yield* openOwn(courseDb, { courseId, owner })).latest
    const beatId = yield* digest.digestHex(
      Digest.sha256,
      bytesOf([courseId, version, beat.skillId, beat.title, beat.refs, beat.payload])
    )
    const createdAt = DateTime.toEpochMillis(yield* DateTime.now)
    const row = { ...beat, beatId, courseId, version, createdAt }
    const [saved = row] = yield* db
      .insert(sharedBeats)
      .values(row)
      .onConflictDoUpdate({ target: sharedBeats.beatId, set: { pinned: beat.pinned } })
      .returning()
    return beatView(saved)
  })

  const findBeats = Effect.fn("CourseStore.findBeats")(function* ({ ref, skillId, ...seen }: Input<"findBeats">) {
    yield* open(courseDb, seen)
    const cites = sql`EXISTS (SELECT 1 FROM json_each(${sharedBeats.refs}) WHERE value = ${ref})`
    const rows = yield* db
      .select()
      .from(sharedBeats)
      .where(
        and(
          eq(sharedBeats.courseId, seen.courseId),
          skillId === undefined ? undefined : eq(sharedBeats.skillId, skillId),
          ref === undefined ? undefined : cites
        )
      )
      .orderBy(desc(sharedBeats.pinned), desc(sharedBeats.createdAt), asc(sharedBeats.beatId))
      .limit(MOST_BEATS)
    return rows.map(beatView)
  })

  return { listSources, readSource, getPassage, saveBeat, findBeats }
}

/** More than anyone looks through for one to show again. */
const MOST_BEATS = 50

const bytesOf = (parts: ReadonlyArray<unknown>) => new TextEncoder().encode(JSON.stringify(parts))
