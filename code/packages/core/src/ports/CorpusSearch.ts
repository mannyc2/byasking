import { Context, DateTime, Effect, Layer, Option, Ref, Schema } from "effect"
import { CourseId, type LearnerId, Refusal } from "@tutor/domain"
import { Instant } from "../views.ts"

export const SourceId = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(128)).pipe(
  Schema.brand("SourceId")
)
export type SourceId = typeof SourceId.Type

/** How a text numbers its parts: Plato's pages, Aristotle's lines, or the headings and paragraphs of anything else. */
export const ReferenceScheme = Schema.Literals(["stephanus", "bekker", "heading"])
export type ReferenceScheme = typeof ReferenceScheme.Type

/** The first and last place of a passage. One place is both. */
export interface RefRange {
  readonly from: string
  readonly to: string
}

/** `80d`, `1094a1` or `sec-1.2`. A page (`80`), a column (`1094a`) or a section (`sec-1`) holds everything under it. */
const PLACE = String.raw`sec-\d+(?:\.\d+)*|\d{1,4}(?:[a-e]\d{0,3})?`
const RANGE = new RegExp(String.raw`^(${PLACE})(?:\s*[-–]\s*(${PLACE}|[a-e]\d{0,3}))?$`)
const ONE_PLACE = new RegExp(`^(?:${PLACE})$`)

/** The end of a range may leave out what it shares with the start: `82b-c`, `1094a1-16`, `sec-1.2-4`. */
const endOf = (from: string, to: string): string => {
  const page = /^\d+/.exec(from)?.[0]
  if (/^[a-e]/.test(to)) return `${page ?? ""}${to}`
  const sharesStart = /^\d+$/.test(to) && /[a-e.]\d+$/.test(from)
  return sharesStart && (page === undefined || Number(to) < Number(page)) ? from.replace(/\d+$/, to) : to
}

/** Reads `80d` or `80d-82b`. None for anything that can't be a reference. */
export const parseRefRange = (text: string): Option.Option<RefRange> => {
  const [, from, end] = RANGE.exec(text.trim().toLowerCase()) ?? []
  if (from === undefined) return Option.none()
  const to = end === undefined ? from : endOf(from, end)
  return ONE_PLACE.test(to) ? Option.some({ from, to }) : Option.none()
}

/** A passage's reference as it is written: `80d`, or `80d-82b`. */
export const rangeText = ({ from, to }: RefRange): string => (from === to ? from : `${from}-${to}`)

/** Whether a place names this unit or something it is part of: `80` holds `80d`, and `1094a` holds `1094a5`. */
export const holdsRef = (place: string, ref: string): boolean =>
  ref === place || (ref.startsWith(place) && (/\d$/.test(place) ? /^[a-e.]/ : /^\d/).test(ref.slice(place.length)))

/** The units of a passage, in order, or none when either end isn't in the text. */
export const unitsIn = <U extends { readonly ref: string }>(units: ReadonlyArray<U>, { from, to }: RefRange) => {
  const first = units.findIndex(({ ref }) => holdsRef(from, ref))
  const last = units.findLastIndex(({ ref }) => holdsRef(to, ref))
  return first === -1 ? [] : units.slice(first, last + 1)
}

/** A piece of a source that never crosses a reference unit. A long unit is several, which read on from each other. */
export interface CorpusChunk {
  readonly courseId: CourseId
  readonly seq: number
  readonly ref: string
  readonly text: string
  /** The same unit in the language it was written in, when the course carries it. */
  readonly original: string | null
}

export const SourceView = Schema.Struct({
  sourceId: SourceId,
  title: Schema.String,
  edition: Schema.String,
  translator: Schema.String,
  licence: Schema.String,
  referenceScheme: ReferenceScheme,
  /** Whether the original language stands beside the translation. */
  includesOriginal: Schema.Boolean,
  status: Schema.Literals(["ingesting", "ready", "failed"]),
  createdAt: Instant
})
export type SourceView = typeof SourceView.Type

export interface NewSource {
  readonly courseId: CourseId
  readonly owner: LearnerId
  /** What citations call it: `Meno` in `[[Meno 80d]]`. */
  readonly title: string
  readonly edition: string
  readonly translator: string
  readonly licence: string
  readonly referenceScheme: ReferenceScheme
  readonly text: string
  readonly includeOriginal: boolean
  /** The original language, with the same references as `text`. Kept only when `includeOriginal` says so. */
  readonly originalText: string | null
}

export const SourceAdded = Schema.Struct({
  source: SourceView,
  /** This text was stored already, so nothing had to be taken in. */
  reused: Schema.Boolean
})
export type SourceAdded = typeof SourceAdded.Type

export const PassageUnit = Schema.Struct({
  ref: Schema.String,
  text: Schema.String,
  original: Schema.NullOr(Schema.String)
})
export type PassageUnit = typeof PassageUnit.Type

export interface Passage {
  readonly source: SourceView
  readonly units: ReadonlyArray<PassageUnit>
}

/** Whether a reader who doesn't own the course sees this source: it's ready, and the last publish covered it. */
export const isShared = (source: Pick<SourceView, "status" | "createdAt">, publishedAt: DateTime.Utc | null): boolean =>
  source.status === "ready" &&
  publishedAt !== null &&
  DateTime.toEpochMillis(source.createdAt) <= DateTime.toEpochMillis(publishedAt)

export const CorpusHit = Schema.Struct({
  sourceId: SourceId,
  ref: Schema.String,
  /** Higher is closer. It only ranks hits of one search against each other. */
  score: Schema.Finite,
  snippet: Schema.String
})
export type CorpusHit = typeof CorpusHit.Type

const STOP_WORDS = new Set(
  "a an and are as at be but by can do does for from had has have he her his how i if in is it its me my not of on or she so that the their them then there they this to was we were what when where which who why will with you your".split(
    " "
  )
)

/** What to look a question up by: its words without the ones every page has, or all of them when nothing else is left. */
export const searchWords = (query: string): ReadonlyArray<string> => {
  const words = Array.from(
    new Set(
      query
        .normalize("NFC")
        .toLowerCase()
        .replace(/['’]s(?![\p{L}\p{N}])/gu, "")
        .match(/[\p{L}\p{N}\p{M}]+/gu) ?? []
    )
  )
  const telling = words.filter((word) => !STOP_WORDS.has(word))
  return (telling.length > 0 ? telling : words).slice(0, 16)
}

const SNIPPET = 240

/** The stretch of a passage around the first word that was looked for, cut between words. */
export const snippetOf = (text: string, words: ReadonlyArray<string>): string => {
  const line = text.replace(/\s+/g, " ").trim()
  if (line.length <= SNIPPET) return line
  const spaced = ` ${line.toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, " ")}`
  const at = Math.min(...words.map((word) => spaced.indexOf(` ${word}`)).filter((found) => found >= 0), line.length)
  const around = at === line.length ? 0 : Math.max(0, Math.min(at - SNIPPET / 3, line.length - SNIPPET))
  const start = around === 0 ? 0 : line.indexOf(" ", around) + 1
  const end = line.length - start <= SNIPPET ? line.length : line.lastIndexOf(" ", start + SNIPPET)
  return `${start > 0 ? "… " : ""}${line.slice(start, end > start ? end : start + SNIPPET)}${end < line.length ? " …" : ""}`
}

export interface SearchCorpusRequest {
  readonly courseId: CourseId
  readonly query: string
  readonly limit: number
  /** Only these of the course's sources. Whoever calls passes the ones this reader may see. */
  readonly sourceIds?: ReadonlyArray<SourceId> | undefined
}

/** The index over every course's texts. It ranks; `CourseStore` says who may read what. */
export class CorpusSearch extends Context.Service<
  CorpusSearch,
  {
    /** Adds a source's chunks. Sending the same ones again changes nothing. */
    readonly indexChunks: (sourceId: SourceId, chunks: ReadonlyArray<CorpusChunk>) => Effect.Effect<void>
    /** The closest passages first, each reference unit at most once. */
    readonly search: (request: SearchCorpusRequest) => Effect.Effect<ReadonlyArray<CorpusHit>>
  }
>()("@tutor/core/ports/CorpusSearch") {
  /** For tests: ranks a chunk by how many of the question's words it has. */
  static readonly inMemory = Layer.effect(
    CorpusSearch,
    Effect.gen(function* () {
      const index = yield* Ref.make<ReadonlyMap<SourceId, ReadonlyArray<CorpusChunk>>>(new Map())
      return CorpusSearch.of({
        indexChunks: (sourceId, chunks) => Ref.update(index, (all) => new Map(all).set(sourceId, chunks)),
        search: ({ courseId, limit, query, sourceIds }) =>
          Effect.map(Ref.get(index), (all) => {
            const words = searchWords(query)
            const best = new Map<string, CorpusHit>()
            for (const [sourceId, chunks] of all) {
              if (sourceIds !== undefined && !sourceIds.includes(sourceId)) continue
              for (const { courseId: of, ref, text } of chunks) {
                const score = words.filter((word) => text.toLowerCase().includes(word)).length / words.length
                const key = `${sourceId} ${ref}`
                if (of !== courseId || !(score > (best.get(key)?.score ?? 0))) continue
                best.set(key, { sourceId, ref, score, snippet: snippetOf(text, words) })
              }
            }
            return Array.from(best.values())
              .toSorted((a, b) => b.score - a.score)
              .slice(0, limit)
          })
      })
    })
  )
}

export class UnknownSource extends Refusal<UnknownSource, { readonly brand: unique symbol }>()(
  "UnknownSource",
  { sourceId: Schema.String },
  ({ sourceId }) =>
    `No source "${sourceId}" in this course. Source ids come from the course's own texts. Fix: call search_corpus and use a sourceId it returns.`
) {}

export class UnknownPassage extends Refusal<UnknownPassage, { readonly brand: unique symbol }>()(
  "UnknownPassage",
  { sourceId: SourceId, ref: Schema.String },
  ({ ref }) =>
    `There is no ${ref} in this source. References follow the text's own numbering, such as 80d or 80d-82b. Fix: call search_corpus and use a ref it returns.`
) {}

/** One thing a beat says about a text that the text doesn't bear out. */
export const CitationProblem = Schema.Struct({
  kind: Schema.Literals(["malformed", "unknown-work", "unknown-passage", "misquoted"]),
  /** The citation or the quotation, as the beat has it. */
  written: Schema.String,
  message: Schema.String
})
export type CitationProblem = typeof CitationProblem.Type

export class CitationRejected extends Refusal<CitationRejected, { readonly brand: unique symbol }>()(
  "CitationRejected",
  { problems: Schema.NonEmptyArray(CitationProblem) },
  (refused) => {
    const said = refused.problems.map(({ message }) => message).join(" ")
    return `${said} Every citation has to be in the course's texts, and every quotation word for word. Fix: look the passage up with search_corpus and get_passage, then quote what it says or take the quotation marks off.`
  }
) {}

/** The text can't be split, so nothing in it could be cited. */
export class SourceUnreadable extends Refusal<SourceUnreadable, { readonly brand: unique symbol }>()(
  "SourceUnreadable",
  { field: Schema.Literals(["text", "originalText"]), scheme: ReferenceScheme },
  ({ field, scheme }) =>
    `${field} has no ${scheme} references in it. A source is split where its references stand, so passages can be cited. Fix: send a text with its marks in brackets, such as [80d] or [1094a1], or use the heading scheme.`
) {}

export class NotCourseOwner extends Refusal<NotCourseOwner, { readonly brand: unique symbol }>()(
  "NotCourseOwner",
  { courseId: CourseId },
  ({ courseId }) =>
    `Course "${courseId}" belongs to someone else. Only its owner can change it or see its counts. Fix: make a course of your own with create_course.`
) {}

export class RightsNotConfirmed extends Refusal<RightsNotConfirmed, { readonly brand: unique symbol }>()(
  "RightsNotConfirmed",
  { courseId: CourseId },
  ({ courseId }) =>
    `Course "${courseId}" wasn't made public. Its owner has to say they may share every text in it. Fix: ask the learner, and send rightsConfirmed only if they say yes; or share it by link.`
) {}
