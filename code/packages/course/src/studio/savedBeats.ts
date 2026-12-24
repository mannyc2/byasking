import { Context, Effect, Layer, Option, Ref, Schema } from "effect"
import { Refusal } from "@tutor/domain"
import type { CourseId, CourseVersion, LearnerId, SkillId, UnknownCourse } from "@tutor/domain"
import type { SavedBeat } from "@tutor/core/capabilities/corpus"
import type { NotCourseOwner } from "@tutor/core/ports/CorpusSearch"
import { CourseStore, type Viewer } from "@tutor/core/ports/CourseStore"
import { BeatCheck, type CitationRejected } from "../beatCheck.ts"
import { featureHash } from "../embeddings/featureHash.ts"
import { Embedder, VectorIndex } from "../embeddings/port.ts"
import { cosine } from "../vectorIndex.ts"
import {
  type AuthoredBeat,
  type BeatKind,
  checkedWords,
  decodeDraft,
  decodePayload,
  draftOf,
  encodePayload,
  type SavedBeatPayload
} from "./beatPayload.ts"
import { type ReuseRateReport, reuseRateReport, type ServeOutcome } from "./reuseReport.ts"

/** A beat that isn't one the stage could show: too long a caption, too many parts and the like. */
export class BeatRefused extends Refusal<BeatRefused, { readonly brand: unique symbol }>()(
  "BeatRefused",
  {
    title: Schema.String,
    reason: Schema.String
  },
  ({ reason, title }) => `"${title}" can't be saved: ${reason}`
) {}

export interface IndexedBeat {
  readonly beat: SavedBeat
  readonly kind: BeatKind
  /** The passages it cites, as BeatCheck found them. */
  readonly refs: ReadonlyArray<string>
  /** False when the same beat was saved already, so nothing was written. */
  readonly added: boolean
}

/** A saved beat that fits a request, ready to play with no model call. */
export interface BeatMatch {
  readonly beat: SavedBeat
  readonly payload: SavedBeatPayload
  /** How close its words are to the request's, from 0; 0 when the request gave none. */
  readonly similarity: number
  /** Whether it was saved for the very version the learner is on, rather than an earlier one with the same skill. */
  readonly sameVersion: boolean
}

export interface BeatRequest {
  readonly courseId: CourseId
  readonly viewer: Viewer
  /** The version the learner's enrolment is pinned to. Beats saved for a later one aren't offered. */
  readonly version: CourseVersion
  readonly skillId: SkillId
  readonly kind?: BeatKind | undefined
  /** What the learner is working on, in words, to prefer the beat closest to it. */
  readonly query?: string | undefined
}

/** A saved beat to play, or word that one has to be written. */
export type Served =
  | { readonly _tag: "Reused"; readonly match: BeatMatch; readonly tokens: 0 }
  | { readonly _tag: "NeedsWriter"; readonly skillId: SkillId; readonly kind: BeatKind | null }

const better = (a: BeatMatch, b: BeatMatch): number =>
  Number(b.sameVersion) - Number(a.sameVersion) ||
  Number(b.beat.pinned) - Number(a.beat.pinned) ||
  b.similarity - a.similarity

/**
 * The saved-beat reuse engine. A beat is saved only after BeatCheck has found every citation in the course's texts and
 * every quotation word for word, and it is kept by course, version, skill and kind. A learner who needs a beat that
 * already exists gets it at no model cost; the engine keeps count, so an owner can see where saving one would pay.
 */
export class SavedBeatReuse extends Context.Service<
  SavedBeatReuse,
  {
    readonly index: (input: {
      readonly courseId: CourseId
      readonly owner: LearnerId
      readonly beat: AuthoredBeat
    }) => Effect.Effect<IndexedBeat, BeatRefused | CitationRejected | UnknownCourse | NotCourseOwner>
    readonly match: (request: BeatRequest) => Effect.Effect<ReadonlyArray<BeatMatch>, UnknownCourse>
    readonly serve: (request: BeatRequest) => Effect.Effect<Served, UnknownCourse>
    readonly report: (input: {
      readonly courseId: CourseId
      readonly viewer: Viewer
      readonly skills?: ReadonlyArray<SkillId> | undefined
    }) => Effect.Effect<ReuseRateReport, UnknownCourse>
  }
>()("@tutor/course/studio/savedBeats/SavedBeatReuse") {
  static readonly layer = Layer.effect(
    SavedBeatReuse,
    Effect.gen(function* () {
      const store = yield* CourseStore
      const check = yield* BeatCheck
      const embedder = yield* Effect.serviceOption(Embedder)
      const vectors = yield* Effect.serviceOption(VectorIndex)
      const served = yield* Ref.make<ReadonlyArray<ServeOutcome>>([])

      /** Puts a beat's words in the vector index too, when there is one. Search can do without it. */
      const embedBeat = (beat: SavedBeat, words: string) => {
        if (Option.isNone(embedder) || Option.isNone(vectors)) return Effect.void
        const { embed, model } = embedder.value
        return embed([words]).pipe(
          Effect.flatMap(([values = []]) =>
            vectors.value.upsert([
              {
                id: `beat:${beat.beatId}`,
                values,
                metadata: { kind: "beat", textKey: beat.beatId, model, courseId: beat.courseId, skillId: beat.skillId }
              }
            ])
          ),
          Effect.catch((error) => Effect.logWarning("A saved beat wasn't put in the vector index", error))
        )
      }

      const index = Effect.fn("SavedBeatReuse.index")(function* ({
        beat,
        courseId,
        owner
      }: Parameters<SavedBeatReuse["Service"]["index"]>[0]) {
        const refuse = (reason: string) => new BeatRefused({ title: beat.title, reason })
        const draft = yield* decodeDraft(draftOf(beat)).pipe(Effect.mapError((error) => refuse(error.message)))
        const words = checkedWords(beat)
        const refs = yield* check.check({ courseId, viewer: owner, text: words })
        const kind = draft.scene._tag
        const payload = yield* encodePayload({ kind, words, draft }).pipe(
          Effect.mapError((error) => refuse(error.message))
        )
        const { pinned = false, skillId, title } = beat
        const had = yield* store.findBeats({ courseId, viewer: owner, skillId }).pipe(Effect.orDie)
        const same = had.find((one) => one.title === title && JSON.stringify(one.payload) === JSON.stringify(payload))
        if (same !== undefined && same.pinned === pinned) return { beat: same, kind, refs, added: false }
        const saved = yield* store.saveBeat({ courseId, owner, skillId, title, refs, payload, pinned })
        yield* embedBeat(saved, words)
        return { beat: saved, kind, refs, added: same === undefined }
      })

      const match = Effect.fn("SavedBeatReuse.match")(function* ({
        courseId,
        kind,
        query,
        skillId,
        version,
        viewer
      }: BeatRequest) {
        const beats = yield* store.findBeats({ courseId, viewer, skillId })
        const asked = query === undefined || query.trim() === "" ? null : featureHash(query)
        const found = yield* Effect.forEach(
          beats,
          (beat) =>
            decodePayload(beat.payload).pipe(
              Effect.map((payload): ReadonlyArray<BeatMatch> => {
                if (beat.version > version || (kind !== undefined && payload.kind !== kind)) return []
                const similarity = asked === null ? 0 : cosine(asked, featureHash(payload.words))
                return [{ beat, payload, similarity, sameVersion: beat.version === version }]
              }),
              // A payload from before this engine, or written by hand, isn't one it can play.
              Effect.orElseSucceed((): ReadonlyArray<BeatMatch> => [])
            ),
          { concurrency: 1 }
        )
        return found.flat().toSorted(better)
      })

      const serve = Effect.fn("SavedBeatReuse.serve")(function* (request: BeatRequest) {
        const [best] = yield* match(request)
        const { courseId, kind = null, skillId } = request
        yield* Ref.update(served, (all) => [...all, { courseId, skillId, kind, reused: best !== undefined }])
        return best === undefined
          ? ({ _tag: "NeedsWriter", skillId, kind } as const)
          : ({ _tag: "Reused", match: best, tokens: 0 } as const)
      })

      const report = Effect.fn("SavedBeatReuse.report")(function* ({
        courseId,
        skills = [],
        viewer
      }: Parameters<SavedBeatReuse["Service"]["report"]>[0]) {
        const beats = yield* store.findBeats({ courseId, viewer })
        const outcomes = (yield* Ref.get(served)).filter((outcome) => outcome.courseId === courseId)
        return reuseRateReport(outcomes, new Set(beats.map(({ skillId }) => skillId)), skills)
      })

      return SavedBeatReuse.of({ index, match, serve, report })
    })
  )
}

/** Checks a beat's citations and quotations, and saves it for its course, version, skill and kind. */
export const indexSavedBeat = (input: Parameters<SavedBeatReuse["Service"]["index"]>[0]) =>
  SavedBeatReuse.use((engine) => engine.index(input))

/** The saved beats that fit a learner's request, best first: same version, pinned, closest in words. */
export const matchSavedBeats = (request: BeatRequest) => SavedBeatReuse.use((engine) => engine.match(request))

/** A saved beat if one fits, for nothing; otherwise word that a beat has to be written. Each answer is counted. */
export const serveSavedBeat = (request: BeatRequest) => SavedBeatReuse.use((engine) => engine.serve(request))

export { reuseRateReport, TOKENS_PER_BEAT } from "./reuseReport.ts"
export type { ReuseRateReport, ServeOutcome, SkillReuse } from "./reuseReport.ts"
