import { Effect, Layer } from "effect"
import { Digest } from "effect/crypto"
import { sql } from "drizzle-orm"
import { CourseId, LearnerId, SkillId, type SkillSeed } from "@tutor/domain"
import type { NewSource } from "@tutor/core/ports/CorpusSearch"
import { BeatCheck, CorpusSearchLive, CourseDb, CourseStoreLive, type Embed, VectorIndex } from "../src/index.ts"
import { CourseDbMemory } from "../src/db/memory.ts"
import type { PublishInput } from "@tutor/core/capabilities/catalogue"

/** The whole catalogue on a fresh, migrated `:memory:` database, with whichever vectors a test asks for. */
export const catalogue = (vectors: Layer.Layer<VectorIndex> = VectorIndex.none) =>
  BeatCheck.layer.pipe(
    Layer.provideMerge(CourseStoreLive),
    Layer.provideMerge(CorpusSearchLive),
    Layer.provideMerge(CourseDbMemory),
    Layer.provide([Digest.layerWebCrypto, vectors])
  )

export const query = <A extends Record<string, unknown>>(text: string) =>
  CourseDb.use(({ db }) => db.all<A>(sql.raw(text)))

export const [ada, bob] = [LearnerId.make("lrn_ada"), LearnerId.make("lrn_bob")]
export const courseId = CourseId.make("ethics")
export const [virtue, habit] = [SkillId.make("virtue"), SkillId.make("habit")]
export const skills: ReadonlyArray<SkillSeed> = [
  { id: virtue, name: "Define virtue", prerequisites: [] },
  { id: habit, name: "Explain habit", prerequisites: [virtue] }
]
export const newCourse = { courseId, owner: ada, title: "Ethics", description: "On living well.", skills }

export const publishing = (over: Partial<PublishInput> = {}): PublishInput => ({
  courseId,
  owner: ada,
  visibility: "public",
  rightsConfirmed: true,
  summary: "",
  ...over
})

export const newSource = (over: Partial<NewSource> = {}): NewSource => ({
  courseId,
  owner: ada,
  title: "Dialogue",
  edition: "",
  translator: "",
  licence: "Public domain",
  referenceScheme: "stephanus",
  text: "[80a] Virtue is knowledge. [80b] Courage is a part of it.",
  includeOriginal: false,
  originalText: null,
  ...over
})

/**
 * Stands in for a model: each group of words is one direction, so texts about the same thing point the same way however
 * they put it.
 */
export const embedBy =
  (...meanings: ReadonlyArray<ReadonlyArray<string>>): Embed =>
  (texts) =>
    Effect.succeed(
      texts.map((text) => meanings.map((words) => words.filter((word) => text.toLowerCase().includes(word)).length))
    )
