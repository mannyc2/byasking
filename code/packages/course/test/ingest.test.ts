import { describe, expect, it } from "@effect/vitest"
import { Effect, Layer } from "effect"
import { Digest } from "effect/crypto"
import { CourseStore } from "@tutor/core/ports/CourseStore"
import { CorpusIngest } from "../src/ingest/pipeline.ts"
import { importManifest, MAX_PARAGRAPH } from "../src/ingest/manifest.ts"
import {
  decodeEntities,
  detectFormat,
  euclidAsHeadingText,
  euclidLabel,
  htmlToText,
  markdownAsHeadingText,
  previewSplit,
  splitEuclid,
  splitMarkdown,
  toStoredText
} from "../src/ingest/splitters.ts"
import { splitSource } from "../src/splitters.ts"
import { EUCLID_BOOK_I } from "../src/seeds/texts/euclidText.ts"
import { PROGRAMS_AND_PROCESSES } from "../src/seeds/texts/programsText.ts"
import { ada, catalogue, courseId, newCourse } from "./support.ts"

const BOOK_I_START = `BOOK I.
DEFINITIONS.
[Def. I.1] A point is that which has no part.
[Def. I.2] A line is breadthless length.
POSTULATES.
[Post. 1] Let the following be postulated: To draw a straight line from any point to any point.
[C.N. 1] Things which are equal to the same thing are also equal to one another.
Proposition 1.
On a given finite straight line to construct an equilateral triangle.
With centre A and distance AB let the circle BCD be described; [Post. 3] again, with centre B.
[Prop. I.47] In right-angled triangles the square on the side subtending the right angle is equal to the squares.`

describe("Euclid's numbering", () => {
  it("reads definitions, postulates, common notions and propositions in any of their usual forms", () => {
    const { problems, units } = splitEuclid(BOOK_I_START)
    expect(units.map(({ label, ref }) => `${label} ${ref}`)).toEqual([
      "Def. I.1 sec-1.1",
      "Def. I.2 sec-1.2",
      "Post. 1 sec-2.1",
      "C.N. 1 sec-3.1",
      "Prop. I.1 sec-4.1",
      "Prop. I.47 sec-4.47"
    ])
    // A justification in the middle of a line is part of the proof, not a new item.
    expect(units[4]?.text).toContain("[Post. 3] again")
    expect(problems).toEqual([])
    expect(euclidLabel({ book: 1, kind: "cn", number: 5 })).toBe("C.N. 5")
  })

  it("stores Book I so the catalogue's own heading splitter gives back the same references", () => {
    const { units } = splitEuclid(EUCLID_BOOK_I)
    expect(units.length).toBe(81)
    const stored = toStoredText("euclid", EUCLID_BOOK_I)
    expect(stored.referenceScheme).toBe("heading")
    expect(stored.problems).toEqual([])
    const again = splitSource("heading", stored.text)
    expect(again.map(({ ref }) => ref)).toEqual(units.map(({ ref }) => ref))
    expect(again.find(({ ref }) => ref === "sec-1.1")?.text).toContain("A point is that which has no part.")
  })

  it("says when a numbered item is missing, since every citation after it would be off by one", () => {
    const { units } = splitEuclid(
      "[Def. I.1] A point is that which has no part.\n[Def. I.3] The extremities of a line are points."
    )
    expect(euclidAsHeadingText(units).problems.join(" ")).toMatch(/Def\. I\.3 is item 2 of its section/)
  })
})

describe("Markdown", () => {
  it("keeps a fenced block whole, with its blank lines and headings inside it", () => {
    const md = "# Code\nSome prose.\n\n```scheme\n(define x 1)\n\n# not a heading\n(+ x 1)\n```\n\nAfter."
    const units = splitMarkdown(md)
    expect(units.map(({ code, ref }) => `${ref}${code ? " code" : ""}`)).toEqual(["sec-1.1", "sec-1.2 code", "sec-1.3"])
    expect(units[1]?.text).toContain("# not a heading")
    const stored = splitSource("heading", markdownAsHeadingText(md))
    expect(stored.map(({ ref }) => ref)).toEqual(units.map(({ ref }) => ref))
  })

  it("stores the Programs text with every reference the preview shows", () => {
    const preview = previewSplit("markdown", PROGRAMS_AND_PROCESSES)
    const stored = toStoredText("markdown", PROGRAMS_AND_PROCESSES)
    expect(splitSource("heading", stored.text).map(({ ref }) => ref)).toEqual(preview.units.map(({ ref }) => ref))
    expect(preview.units.filter(({ code }) => code).length).toBeGreaterThanOrEqual(10)
  })
})

describe("HTML", () => {
  it("keeps the words and the paragraphs, and drops scripts, styles and comments", () => {
    const html = `<html><head><title>x</title><style>p{}</style></head><body>
      <h1>On Faction</h1><p>Liberty is to faction &mdash; what air is to fire.</p><!-- <p>hidden</p> -->
      <script>alert("no")</script><p data-x='a > b'>Second&nbsp;paragraph &#38; &#x41;.</p>
      <pre>(define x
  1)</pre></body></html>`
    const text = htmlToText(html)
    expect(text).toContain("# On Faction")
    expect(text).toContain("Liberty is to faction — what air is to fire.")
    expect(text).toContain("Second paragraph & A.")
    expect(text).toContain("(define x\n  1)")
    expect(text).not.toMatch(/alert|hidden|p\{\}/)
    expect(decodeEntities("&amp;lt; &unknown; &#999999999;")).toBe("&lt; &unknown; &#999999999;")
  })

  it("reads hostile markup in linear time", () => {
    const hostile = [
      "<".repeat(50_000),
      "<a ".repeat(20_000),
      "<!--".repeat(20_000),
      "&#".repeat(50_000),
      `<p title="${"'".repeat(50_000)}`
    ]
    const started = performance.now()
    for (const html of hostile) htmlToText(html)
    expect(performance.now() - started).toBeLessThan(2_000)
  })

  it("is recognised, and stored as the format its text turns out to be", () => {
    const html = "<h2>One</h2><p>First.</p><h2>Two</h2><p>Second.</p>"
    expect(detectFormat(html)).toBe("html")
    expect(toStoredText("html", html).text).toMatch(/^# One/m)
    expect(detectFormat("[80a] Virtue. [80b] Knowledge.")).toBe("stephanus")
    expect(detectFormat("[1094a1] Every art. [1094a9] But where.")).toBe("bekker")
    expect(detectFormat(BOOK_I_START)).toBe("euclid")
  })
})

describe("book manifests", () => {
  const chapter = (title: string, text: string) => ({ title, text })

  it.effect("imports a JSON book, one section a chapter, leaving out repeats and empty parts", () =>
    Effect.gen(function* () {
      const book = yield* importManifest({
        title: "Essays",
        licence: "CC0",
        chapters: [
          chapter("One", "First paragraph.\n\n# A heading inside\n\nSecond paragraph."),
          chapter("Again", "First  paragraph.\n\n# A heading inside\n\nSecond paragraph."),
          chapter("Cover", "   "),
          { title: "Two", html: "<p>Third.</p><p>Fourth.</p>" }
        ]
      })
      expect(book.chapters.map(({ section, title }) => `${section} ${title}`)).toEqual(["1 One", "2 Two"])
      expect(book.duplicates).toEqual([{ id: "chapter-2", sameAs: "chapter-1" }])
      expect(book.empty).toEqual(["chapter-3"])
      expect(splitSource("heading", book.text).map(({ ref }) => ref)).toEqual([
        "sec-1.1",
        "sec-1.2",
        "sec-1.3",
        "sec-2.1",
        "sec-2.2"
      ])
      expect(book.chapters[0]?.sha256).toMatch(/^[0-9a-f]{64}$/)
    }).pipe(Effect.provide(Digest.layerWebCrypto))
  )

  it.effect("imports an EPUB's spine in order, and refuses a paragraph too long to cite", () =>
    Effect.gen(function* () {
      const epub = {
        metadata: { title: "Book", rights: "Public domain" },
        manifest: [
          { id: "c2", href: "c2.xhtml", mediaType: "application/xhtml+xml", content: "<p>Later.</p>" },
          {
            id: "c1",
            href: "c1.xhtml",
            mediaType: "application/xhtml+xml",
            title: "Start",
            content: "<p>Earlier.</p>"
          },
          { id: "css", href: "a.css", mediaType: "text/css", content: "p{}" }
        ],
        spine: ["c1", "c2", "css"]
      }
      const book = yield* importManifest(epub)
      expect(book.chapters.map(({ title }) => title)).toEqual(["Start", "Part 2"])
      expect(book.licence).toBe("Public domain")
      const long = yield* Effect.flip(
        importManifest({ title: "x", licence: "y", chapters: [chapter("Huge", "word ".repeat(MAX_PARAGRAPH))] })
      )
      expect(long.problems.join(" ")).toMatch(/Huge/)
      const bad = yield* Effect.flip(importManifest({ nothing: true }))
      expect(bad._tag).toBe("ManifestRejected")
    }).pipe(Effect.provide(Digest.layerWebCrypto))
  )
})

describe("CorpusIngest", () => {
  const ingest = Effect.provide(CorpusIngest.layer.pipe(Layer.provide(Digest.layerWebCrypto)))
  it.effect("adds a Euclid text so citations by proposition resolve, and stores it once", () =>
    Effect.gen(function* () {
      const store = yield* CourseStore
      yield* store.createSharedCourse(newCourse)
      const corpus = yield* CorpusIngest
      const source = {
        courseId,
        owner: ada,
        title: "Elements",
        edition: "",
        translator: "Heath",
        licence: "PD",
        includeOriginal: false,
        originalText: null
      }
      const first = yield* corpus.add({ ...source, format: "euclid", text: EUCLID_BOOK_I })
      const again = yield* corpus.add({ ...source, format: "euclid", text: EUCLID_BOOK_I })
      expect(again.reused).toBe(true)
      expect(again.source.sourceId).toBe(first.source.sourceId)
      const passage = yield* store.getPassage({
        courseId,
        viewer: ada,
        sourceId: first.source.sourceId,
        from: "sec-4.47",
        to: "sec-4.47"
      })
      expect(passage.units[0]?.text).toContain("the square on the side subtending the right angle")
      const refused = yield* Effect.flip(corpus.add({ ...source, format: "euclid", text: "No numbered items at all." }))
      expect(refused._tag).toBe("IngestRejected")
    }).pipe(ingest, Effect.provide(catalogue()))
  )
})
