import { Effect, ErrorReporter, Schema } from "effect"
import { Digest } from "effect/crypto"
import { normalise } from "../ingest.ts"
import { htmlToText } from "./html.ts"
import { markdownAsHeadingText, splitMarkdown } from "./markdown.ts"

/**
 * A book that comes in parts: a JSON corpus with its chapters, or an EPUB's package read out as JSON (its metadata,
 * manifest and spine, with each XHTML item's content). Either becomes one source in the heading scheme, a chapter to a
 * section, so `sec-3.12` is the twelfth paragraph of the third chapter.
 */
const Text = Schema.String.check(Schema.isMaxLength(2_000_000))
const Label = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(200))

export const JsonCorpus = Schema.Struct({
  title: Label,
  licence: Label,
  edition: Schema.optional(Label),
  translator: Schema.optional(Label),
  chapters: Schema.Array(
    Schema.Struct({
      id: Schema.optional(Label),
      title: Label,
      text: Schema.optional(Text),
      html: Schema.optional(Text)
    })
  ).check(Schema.isMinLength(1), Schema.isMaxLength(2000))
})
export type JsonCorpus = typeof JsonCorpus.Type

export const EpubManifest = Schema.Struct({
  metadata: Schema.Struct({
    title: Label,
    rights: Label,
    creator: Schema.optional(Label),
    translator: Schema.optional(Label),
    edition: Schema.optional(Label)
  }),
  manifest: Schema.Array(
    Schema.Struct({
      id: Label,
      href: Label,
      mediaType: Label,
      title: Schema.optional(Label),
      content: Schema.optional(Text)
    })
  ).check(Schema.isMaxLength(5000)),
  spine: Schema.Array(Label).check(Schema.isMinLength(1), Schema.isMaxLength(2000))
})
export type EpubManifest = typeof EpubManifest.Type

export const CorpusManifest = Schema.Union([JsonCorpus, EpubManifest])

/** The most one paragraph may hold: a unit this long can't be quoted or ranked usefully, and is likely a broken file. */
export const MAX_PARAGRAPH = 20_000
/** The most a whole source may hold, as `add_source` takes it. */
export const MAX_SOURCE = 1_000_000

export class ManifestRejected extends Schema.TaggedError<ManifestRejected, { readonly brand: unique symbol }>()(
  "ManifestRejected",
  { problems: Schema.NonEmptyArray(Schema.String) }
) {
  readonly [ErrorReporter.ignore] = true
  override get message() {
    return `The book couldn't be taken in. ${this.problems.join(" ")}`
  }
}

export interface ImportedChapter {
  readonly id: string
  readonly title: string
  /** The section its paragraphs are cited under. */
  readonly section: number
  readonly paragraphs: number
  readonly characters: number
  readonly sha256: string
}

/** What a book became: one source's worth of text in the heading scheme, and what happened to each part of it. */
export interface ImportedCorpus {
  readonly title: string
  readonly edition: string
  readonly translator: string
  readonly licence: string
  readonly referenceScheme: "heading"
  readonly text: string
  readonly chapters: ReadonlyArray<ImportedChapter>
  /** Parts whose text another part already had, word for word. They are left out, so nothing is cited twice. */
  readonly duplicates: ReadonlyArray<{ readonly id: string; readonly sameAs: string }>
  /** Parts left out for having no text, such as a cover or a table of contents with only links. */
  readonly empty: ReadonlyArray<string>
}

interface Part {
  readonly id: string
  readonly title: string
  readonly text: string
}

const isXhtml = (mediaType: string) => /^(application\/xhtml\+xml|text\/html)$/i.test(mediaType)

/** The parts in reading order, as text. An EPUB's spine names its items; anything that isn't XHTML is skipped. */
const partsOf = (
  book: typeof CorpusManifest.Type
): { readonly parts: ReadonlyArray<Part>; readonly missing: ReadonlyArray<string> } => {
  if ("chapters" in book) {
    const parts = book.chapters.map(({ html, id, text, title }, i) => ({
      id: id ?? `chapter-${i + 1}`,
      title,
      text: html !== undefined ? htmlToText(html) : (text ?? "")
    }))
    return { parts, missing: [] }
  }
  const items = new Map(book.manifest.map((item) => [item.id, item]))
  const missing = book.spine.filter((id) => !items.has(id))
  const parts = book.spine.flatMap((id, i) => {
    const item = items.get(id)
    if (item === undefined || !isXhtml(item.mediaType)) return []
    return [{ id, title: item.title ?? `Part ${i + 1}`, text: htmlToText(item.content ?? "") }]
  })
  return { parts, missing }
}

/** A chapter's own headings would start sections of their own and move every citation after them, so they become paragraphs. */
const asOneSection = (text: string): string => text.replace(/^ {0,3}#{1,6}[ \t]+/gm, "")

/**
 * Reads a book, drops parts that repeat another word for word (by SHA-256 of their normalised text) or have nothing in
 * them, and checks every paragraph's size. A book with nothing left, or with a part that can't be split sensibly, is
 * refused with each problem in words.
 */
export const importManifest = Effect.fn("importManifest")(function* (input: unknown) {
  const book = yield* Schema.decodeUnknownEffect(CorpusManifest)(input).pipe(
    Effect.mapError((error) => new ManifestRejected({ problems: [`It isn't a book manifest: ${error.message}`] }))
  )
  const digest = yield* Digest.Digest
  const { missing, parts } = partsOf(book)
  const problems: Array<string> = missing.map((id) => `The spine names "${id}", which the manifest doesn't have.`)
  const seen = new Map<string, string>()
  const duplicates: Array<{ readonly id: string; readonly sameAs: string }> = []
  const empty: Array<string> = []
  const chapters: Array<ImportedChapter> = []
  const blocks: Array<string> = []
  for (const { id, text, title } of parts) {
    const body = asOneSection(normalise(text))
    const units = splitMarkdown(body)
    // Its paragraphs as they will be stored, so spacing alone doesn't make a part seem new.
    const words = units.map((unit) => unit.text).join("\n\n")
    const sha256 = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(words))
    const sameAs = seen.get(sha256)
    if (units.length === 0) empty.push(id)
    else if (sameAs !== undefined) duplicates.push({ id, sameAs })
    else {
      seen.set(sha256, id)
      const long = units.find((unit) => unit.text.length > MAX_PARAGRAPH)
      if (long !== undefined)
        problems.push(`"${title}" has a paragraph of ${long.text.length} characters, over ${MAX_PARAGRAPH}.`)
      const characters = units.reduce((sum, unit) => sum + unit.text.length, 0)
      chapters.push({ id, title, section: chapters.length + 1, paragraphs: units.length, characters, sha256 })
      blocks.push(`# ${title.replace(/\s+/g, " ").trim()}`, markdownAsHeadingText(body))
    }
  }
  const text = blocks.join("\n\n")
  if (chapters.length === 0) problems.push("No part of it has any text.")
  if (text.length > MAX_SOURCE)
    problems.push(`It has ${text.length} characters, over the ${MAX_SOURCE} one source can hold.`)
  const [first, ...rest] = problems
  if (first !== undefined) return yield* new ManifestRejected({ problems: [first, ...rest] })
  const described =
    "chapters" in book
      ? { title: book.title, licence: book.licence, edition: book.edition ?? "", translator: book.translator ?? "" }
      : {
          title: book.metadata.title,
          licence: book.metadata.rights,
          edition: book.metadata.edition ?? "",
          translator: book.metadata.translator ?? ""
        }
  return { ...described, referenceScheme: "heading", text, chapters, duplicates, empty } satisfies ImportedCorpus
})
