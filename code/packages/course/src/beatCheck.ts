import { Array as Arr, Context, Effect, ErrorReporter, Layer, Schema } from "effect"
import type { CourseId, UnknownCourse } from "@tutor/domain"
import { type Passage, rangeText, type SourceView } from "@tutor/core/ports/CorpusSearch"
import { CourseStore, type Viewer } from "@tutor/core/ports/CourseStore"
import {
  type Citation,
  citationsIn,
  citedFor,
  comparable,
  isQuotedFrom,
  paragraphsIn,
  quotationsIn
} from "./citations.ts"

/** One thing a beat says about a text that the text doesn't bear out. */
export const CitationProblem = Schema.Struct({
  kind: Schema.Literals(["malformed", "unknown-work", "unknown-passage", "misquoted"]),
  /** The citation or the quotation, as the beat has it. */
  written: Schema.String,
  message: Schema.String
})
export type CitationProblem = typeof CitationProblem.Type

export class CitationRejected extends Schema.TaggedError<CitationRejected, { readonly brand: unique symbol }>()(
  "CitationRejected",
  { problems: Schema.NonEmptyArray(CitationProblem) }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    const said = this.problems.map(({ message }) => message).join(" ")
    return `${said} Every citation has to be in the course's texts, and every quotation word for word. Fix: look the passage up with search_corpus and get_passage, then quote what it says or take the quotation marks off.`
  }
}

/** A citation and the passages it can mean. Two translations of one work can share a title, and either will do. */
interface Resolved {
  readonly citation: Citation
  readonly passages: ReadonlyArray<Passage>
  readonly problem: CitationProblem | null
}

/** The sources a citation's work can be: the ones with that title, or else the ones whose title has it in it. */
const sourcesNamed = (sources: ReadonlyArray<SourceView>, work: string): ReadonlyArray<SourceView> => {
  const named = comparable(work)
  const exact = sources.filter(({ title }) => comparable(title) === named)
  return exact.length > 0 ? exact : sources.filter(({ title }) => ` ${comparable(title)} `.includes(` ${named} `))
}

/** A passage's words in each language it has them in, read on across its units. */
const readings = ({ units }: Passage): ReadonlyArray<string> => [
  units.map(({ text }) => text).join(" "),
  units.map(({ original }) => original ?? "").join(" ")
]

/** Checks what a beat cites and quotes against the course's own texts, before anyone is shown it or it is saved. */
export class BeatCheck extends Context.Service<
  BeatCheck,
  {
    /**
     * The passages a beat cites, as `Meno 80d`, for `saveBeat`. It is refused when any citation isn't in the texts the
     * viewer may see, or any quotation isn't in the passage it is cited from. A text that cites nothing has nothing to
     * check, and gives an empty list.
     */
    readonly check: (input: {
      readonly courseId: CourseId
      readonly viewer: Viewer
      readonly text: string
    }) => Effect.Effect<ReadonlyArray<string>, UnknownCourse | CitationRejected>
  }
>()("@tutor/course/beatCheck") {
  static readonly layer = Layer.effect(
    BeatCheck,
    Effect.gen(function* () {
      const store = yield* CourseStore
      return BeatCheck.of({
        check: Effect.fn("BeatCheck.check")(function* ({ text, ...seen }) {
          const sources = yield* store.listSources(seen)

          const resolve = Effect.fnUntraced(function* (citation: Citation) {
            const { names, written } = citation
            const refused = (kind: CitationProblem["kind"], message: string): Resolved => {
              return { citation, passages: [], problem: { kind, written, message } }
            }
            if (names === null)
              return refused("malformed", `${written} doesn't name a work and a place, as [[Meno 80d]] does.`)
            const called = sourcesNamed(sources, names.work)
            if (called.length === 0) return refused("unknown-work", `No text in this course is called "${names.work}".`)
            const { from, to } = names
            const found = yield* Effect.forEach(called, ({ sourceId }) =>
              store.getPassage({ ...seen, sourceId, from, to }).pipe(
                Effect.asSome,
                Effect.catchTag(["UnknownPassage", "UnknownSource"], () => Effect.succeedNone)
              )
            )
            const passages = Arr.getSomes(found)
            return passages.length > 0
              ? ({ citation, passages, problem: null } satisfies Resolved)
              : refused("unknown-passage", `There is no ${rangeText(names)} in "${names.work}".`)
          })

          const citations = citationsIn(text)
          const resolved = yield* Effect.forEach(citations, resolve, { concurrency: 4 })
          const passagesOf = new Map(resolved.map(({ citation, passages }) => [citation, passages]))

          const misquoted = paragraphsIn(text).flatMap((paragraph) =>
            quotationsIn(paragraph).flatMap((quotation): ReadonlyArray<CitationProblem> => {
              // A citation that doesn't hold is a problem of its own. There is nothing to check its quotation against.
              const passages = citedFor(quotation, paragraph, citations).flatMap((one) => passagesOf.get(one) ?? [])
              if (passages.length === 0) return []
              if (passages.flatMap(readings).some((reading) => isQuotedFrom(quotation.words, reading))) return []
              const where = Arr.dedupe(passages.map(refOf)).join(" or ")
              const message = `"${quotation.words}" isn't in ${where}.`
              return [{ kind: "misquoted", written: quotation.words, message }]
            })
          )

          const problems = [...resolved.flatMap(({ problem }) => problem ?? []), ...misquoted]
          if (Arr.isReadonlyArrayNonEmpty(problems)) return yield* new CitationRejected({ problems })
          return Arr.dedupe(
            resolved.flatMap(({ citation, passages }) => passages.slice(0, 1).map((one) => citedAs(one, citation)))
          )
        })
      })
    })
  )
}

/** A passage as a citation names it, with its source's own title. */
const refOf = ({ source, units }: Passage): string =>
  `${source.title} ${rangeText({ from: units[0]?.ref ?? "", to: units.at(-1)?.ref ?? "" })}`

const citedAs = ({ source }: Passage, { names }: Citation): string =>
  names === null ? source.title : `${source.title} ${rangeText(names)}`
