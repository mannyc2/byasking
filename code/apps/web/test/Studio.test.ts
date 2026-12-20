import { describe, expect, it } from "@effect/vitest"
import { CourseId, SkillId } from "@tutor/domain"
import { DateTime, Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"
import { HtmlLocator, HtmlPlay, TestFiles } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { afterEach, beforeEach, vi } from "vitest"
import { StudioPage } from "../src/pages/Studio.ts"
import { checkLocally } from "../src/studio/citations.logic.ts"
import {
  fileRefusal,
  guessSplitter,
  LONG_UNIT,
  MOST_FILE_BYTES,
  previewSplit,
  storedText,
  titleFromFile,
  withDropped
} from "../src/studio/corpusPanel.logic.ts"
import { publishRefusal, skillChanges } from "../src/studio/publishPanel.logic.ts"
import { splitByHeading } from "../src/studio/splitters.logic.ts"
import { separatorsIn } from "./support/records.ts"

const meno = [
  "[80a] Can you tell me, Socrates, whether virtue can be taught?",
  "[80b] Or is it got by practice, or does it come to men by nature?",
  "[80b] A second mark for the same place.",
  "[79e] A mark from before the last."
].join("\n\n")

const elements = [
  "BOOK I. DEFINITIONS.",
  "[Def. I.1] A point is that which has no part.",
  "[Def. I.2] A line is breadthless length.",
  "[Post. 1] To draw a straight line from any point to any point.",
  "[Prop. I.1] On a given finite straight line to construct an equilateral triangle."
].join("\n")

const guide = [
  "# Setup",
  "Install it first.",
  "```sh",
  "npm i",
  "",
  "# not a heading",
  "run",
  "```",
  "",
  "After that, run it."
].join("\n")

/** The places the stored text gives back, as the server's heading splitter reads it. */
const storedRefs = (text: string) => splitByHeading(text).map(({ ref }) => ref)

describe("splitting a pasted text", () => {
  it("reads Stephanus marks, and says which it read as text because they came out of order", () => {
    const preview = previewSplit("stephanus", meno)
    expect(preview.units.map(({ ref }) => ref)).toEqual(["80a", "80b"])
    // As on the server, a mark it can't use stays in the words.
    expect(preview.units[1]?.text).toBe(
      "Or is it got by practice, or does it come to men by nature?\n[80b] A second mark for the same place.\n[79e] A mark from before the last."
    )
    expect(preview.warnings).toEqual([
      "2 Stephanus marks are out of order or repeat one before them, and were read as text."
    ])
    expect(guessSplitter(meno)).toBe("stephanus")
    expect(previewSplit("stephanus", "No marks at all.").warnings).toEqual([
      "No Stephanus references were found, so nothing in it could be cited."
    ])
  })

  it("puts Euclid's items under the sections the heading scheme cites, with the label his readers use", () => {
    const preview = previewSplit("euclid", elements)
    expect(preview.units.map(({ label, ref }) => [label, ref])).toEqual([
      ["Def. I.1", "sec-1.1"],
      ["Def. I.2", "sec-1.2"],
      ["Post. 1", "sec-2.1"],
      ["Prop. I.1", "sec-4.1"]
    ])
    expect(preview.warnings).toEqual([])
    expect(guessSplitter(elements)).toBe("euclid")
    // Stored as heading Markdown that splits back into the same places.
    const stored = storedText("euclid", elements)
    expect(stored.referenceScheme).toBe("heading")
    expect(storedRefs(stored.text)).toEqual(expect.arrayContaining(preview.units.map(({ ref }) => ref)))
    const gap = previewSplit("euclid", "[Prop. I.47] In right-angled triangles the square on the side.")
    expect(gap.warnings).toEqual(["Prop. I.47 is item 1 of its section: one before it is missing."])
  })

  it("never cuts a fenced code block, and stores Markdown so the heading scheme finds the same places", () => {
    const preview = previewSplit("markdown", guide)
    expect(preview.units).toEqual([
      { ref: "sec-1.1", label: "sec-1.1", text: "Setup\nInstall it first.", code: false },
      { ref: "sec-1.2", label: "sec-1.2", text: "```sh\nnpm i\n\n# not a heading\nrun\n```", code: true },
      { ref: "sec-1.3", label: "sec-1.3", text: "After that, run it.", code: false }
    ])
    const stored = storedText("markdown", guide)
    expect(storedRefs(stored.text)).toEqual(["sec-1.1", "sec-1.2", "sec-1.3"])
    // Plain headings know nothing of fences: they take the code's comment for a heading and cut the block there.
    expect(previewSplit("heading", guide).units.map(({ ref }) => ref)).toEqual(["sec-1.1", "sec-2.1", "sec-2.2"])
  })

  it("warns of a passage too long to quote from", () => {
    const long = `# One\n\n${"word ".repeat(LONG_UNIT / 4)}`
    expect(previewSplit("heading", long).warnings).toEqual(["sec-1.1 is very long, so it is hard to quote from."])
  })
})

describe("testing a citation against the preview", () => {
  const units = previewSplit("stephanus", meno).units

  it("finds each citation's passage, and the quotation in it", () => {
    expect(checkLocally("Meno asks “whether virtue can be taught” [[Meno 80a]].", "Meno", units)).toEqual({
      _tag: "Passed",
      refs: ["Meno 80a"]
    })
    expect(checkLocally("It cites nothing.", "Meno", units)).toEqual({ _tag: "Passed", refs: [] })
  })

  it("says what is wrong with each citation, a sentence each", () => {
    const answer = checkLocally(
      "He asks “whether virtue is taught” [[Meno 80a]]. See [[Meno 99c]], [[Republic 80a]] and [[Meno]].",
      "Meno",
      units
    )
    expect(answer._tag === "Refused" && answer.problems.map(({ kind, message }) => [kind, message])).toEqual([
      ["unknown-passage", 'There is no 99c in "Meno".'],
      ["unknown-work", 'The text here is "Meno", not "Republic".'],
      ["malformed", "[[Meno]] doesn't name a work and a place, as [[Meno 80d]] does."],
      ["misquoted", '"whether virtue is taught" isn\'t in the passage cited.']
    ])
  })
})

describe("the rules for sharing", () => {
  it("refuses public until the owner says they may share every text", () => {
    expect(publishRefusal("public", false)).toMatch(/^Tick the box/)
    expect(publishRefusal("public", true)).toBeNull()
    expect(publishRefusal("link", false)).toBeNull()
    expect(publishRefusal(null, true)).toBe("Pick who can open it first.")
  })
})

const at = "2026-12-01T09:00:00.000Z"
const later = "2026-12-10T09:00:00.000Z"

const skill = (skillId: string, name: string, prerequisites: ReadonlyArray<string> = []) => ({
  skillId,
  name,
  prerequisites,
  level: 0,
  dueAt: null,
  misconceptions: []
})

const course = {
  courseId: "meno",
  title: "Plato's Meno",
  version: 2,
  skills: [skill("virtue", "What virtue is"), skill("recollection", "Recollection", ["virtue"])],
  nextSkill: null,
  activeAgent: null
}

const source = (title: string, createdAt: string) => ({
  sourceId: title.toLowerCase(),
  title,
  edition: "Jowett, 1871",
  translator: "Benjamin Jowett",
  licence: "Public domain",
  referenceScheme: "stephanus",
  includesOriginal: false,
  status: "ready",
  createdAt
})

const details = {
  course: {
    courseId: "meno",
    title: "Plato's Meno",
    description: "Whether virtue can be taught.",
    visibility: "link",
    version: 1,
    skills: [{ id: "virtue", name: "Virtue", prerequisites: [] }],
    publishedAt: at,
    mine: true
  },
  sources: [],
  versions: [{ version: 1, title: "Plato's Meno", summary: "First version.", publishedAt: at }]
}

/** The API as the studio sees it, with every request's body kept to look at. Unknown routes answer 404. */
const server = (routes: Record<string, (body: unknown) => Response>) => {
  vi.stubGlobal("location", new URL("https://tutor.test/"))
  const sent: Array<{ readonly path: string; readonly method: string; readonly body: unknown }> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.sync(() => {
        const body = request.body._tag === "Uint8Array" ? JSON.parse(new TextDecoder().decode(request.body.body)) : null
        sent.push({ path: url.pathname, method: request.method, body })
        const route = routes[`${request.method} ${url.pathname}`]
        return HttpClientResponse.fromWeb(
          request,
          route?.(body) ?? Response.json({ _tag: "NotFound" }, { status: 404 })
        )
      })
    )
  )
  const page = Layer.mergeAll(layer, TestFiles.layer, DateTime.layerCurrentZoneNamed("Europe/Athens")).pipe(
    Layer.provideMerge(TestHost.layer())
  )
  return {
    page,
    sent,
    to: (path: string) => sent.filter((request) => request.method === "POST" && request.path === path)
  }
}

const button = (name: string | RegExp) => HtmlLocator.role("button", { name })
const tab = (name: string) => HtmlLocator.role("tab", { name })
const openStudio = HtmlPlay.make(StudioPage, { courseId: CourseId.make("meno") })

describe("the texts on the studio page", () => {
  afterEach(() => void vi.unstubAllGlobals())

  it.effect("previews a pasted text, refuses it without a title, adds it, and tests a citation here", () => {
    const api = server({
      "GET /api/courses/meno": () => Response.json(course),
      "GET /api/courses/meno/sources": () => Response.json({ sources: [source("Republic", at)] }),
      "POST /api/courses/meno/sources": () => Response.json({ source: source("Meno", later), reused: false })
    })
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.click(tab("Texts"))
      yield* play.expect(Locator.text("Republic")).toExist()
      yield* play.type(HtmlLocator.label("Text"), meno)
      yield* play.expect(Locator.text("It splits into 2 passages.")).toExist()
      yield* play.expect(Locator.text("2 Stephanus marks are out of order", { exact: false })).toExist()
      yield* play.click(button("Add text"))
      yield* play.expect(Locator.text("Give it a title: citations name it.")).toExist()
      expect(api.to("/api/courses/meno/sources")).toEqual([])
      yield* play.type(HtmlLocator.label("Title"), "Meno")
      yield* play.type(HtmlLocator.label("Licence"), "Public domain")
      yield* play.click(button("Add text"))
      expect(api.to("/api/courses/meno/sources").map(({ body }) => body)).toEqual([
        { courseId: "meno", title: "Meno", licence: "Public domain", referenceScheme: "stephanus", text: meno }
      ])
      yield* play.expect(Locator.text('"Meno" was added.')).toExist()
      yield* play.type(
        HtmlLocator.label("Something the tutor might say"),
        "He asks “whether virtue can be taught” [[Meno 80a]]."
      )
      yield* play.click(button("Check citations"))
      yield* play.expect(Locator.text("Every citation holds.")).toExist()
      yield* play.expect(Locator.text("Meno 80a", { exact: true })).toExist()
      yield* play.expect(Locator.text("Checked here, against the text previewed above.")).toExist()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(api.page))
  })

  it.effect("shows Euclid's label beside each place, and the server's own check when it has one", () => {
    const api = server({
      "GET /api/courses/meno": () => Response.json(course),
      "POST /api/courses/meno/beats/check": () =>
        Response.json(
          {
            problems: [
              {
                kind: "unknown-work",
                written: "[[Elements sec-4.1]]",
                message: 'No text in this course is called "Elements".'
              }
            ]
          },
          { status: 422 }
        )
    })
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.click(tab("Texts"))
      yield* play.expect(Locator.text("This server can't list a course's texts yet.")).toExist()
      yield* play.type(HtmlLocator.label("Text"), elements)
      yield* play.expect(Locator.text("Prop. I.1", { exact: true })).toExist()
      yield* play.expect(Locator.text("sec-4.1", { exact: true })).toExist()
      yield* play.type(HtmlLocator.label("Something the tutor might say"), "See [[Elements sec-4.1]].")
      yield* play.click(button("Check citations"))
      yield* play.expect(Locator.text('No text in this course is called "Elements".')).toExist()
      yield* play.expect(Locator.text("Checked by the server, against the course's texts.")).toExist()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(api.page))
  })
})

describe("reading a file into the text box", () => {
  it("takes text files up to 2 MB, and says why it won't take others", () => {
    expect(fileRefusal({ name: "meno.txt", type: "text/plain", size: 120 })).toBeNull()
    expect(fileRefusal({ name: "notes.md", type: "", size: 120 })).toBeNull()
    expect(fileRefusal({ name: "photo.png", type: "image/png", size: 120 })).toBe(
      '"photo.png" isn\'t a text file. Add a .txt, .md or .json file, or paste the text.'
    )
    const page = '"page.html" is a web page. Open it in a browser and copy its words in, or save it as plain text.'
    expect(fileRefusal({ name: "page.html", type: "text/html", size: 120 })).toBe(page)
    expect(fileRefusal({ name: "page.html", type: "", size: 120 })).toBe(page)
    expect(fileRefusal({ name: "chapter.xhtml", type: "application/xhtml+xml", size: 120 })).toMatch(/is a web page\./)
    expect(fileRefusal({ name: "saved", type: "text/html", size: 120 })).toMatch(/is a web page\./)
    expect(fileRefusal({ name: "data.json", type: "application/json", size: 120 })).toBeNull()
    expect(fileRefusal({ name: "big.txt", type: "text/plain", size: MOST_FILE_BYTES + 1 })).toBe(
      '"big.txt" is larger than 2 MB, the most the studio reads at once. Paste a part of it instead.'
    )
    expect(titleFromFile("meno.jowett.txt")).toBe("meno.jowett")
    expect(titleFromFile(".profile")).toBe(".profile")
    expect(withDropped("", "Dropped.")).toBe("Dropped.")
    expect(withDropped("Pasted.\n", "Dropped.")).toBe("Pasted.\n\nDropped.")
  })

  const box = HtmlLocator.label("Text")
  const textOnly = { "GET /api/courses/meno": () => Response.json(course) }

  it.effect("fills the text, its title and the preview from a dropped file, and from dropped text", () => {
    const api = server(textOnly)
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.click(tab("Texts"))
      yield* play.drop(box, { files: [new File([meno], "Meno.txt", { type: "text/plain" })] })
      yield* play.expect(Locator.text('Read "Meno.txt" into the box.')).toExist()
      yield* play.expect(box).toHaveValue(meno)
      yield* play.expect(HtmlLocator.label("Title")).toHaveValue("Meno")
      yield* play.expect(HtmlLocator.role("radio", { name: /^Stephanus/ })).toHaveAttributes({ "aria-checked": "true" })
      yield* play.expect(Locator.text("It splits into 2 passages.")).toExist()
      yield* play.drop(box, { data: { "text/plain": "[81a] And a third passage." } })
      yield* play.expect(Locator.text("It splits into 3 passages.")).toExist()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(api.page))
  })

  it.effect(
    "refuses a file over 2 MB, one that isn't text and a web page, in words, and leaves the box as it was",
    () => {
      const api = server(textOnly)
      return Effect.gen(function* () {
        const play = yield* openStudio
        yield* play.click(tab("Texts"))
        const big = new File([new Uint8Array(MOST_FILE_BYTES + 1)], "big.txt", { type: "text/plain" })
        yield* play.drop(box, { files: [big] })
        yield* play.expect(Locator.text('"big.txt" is larger than 2 MB', { exact: false })).toExist()
        yield* play.drop(box, {
          files: [new File([new Uint8Array([137, 80, 78, 71])], "photo.png", { type: "image/png" })]
        })
        yield* play.expect(Locator.text('"photo.png" isn\'t a text file.', { exact: false })).toExist()
        yield* play.drop(box, { files: [new File(["<p>Hi</p>"], "page.html", { type: "text/html" })] })
        yield* play.expect(Locator.text('"page.html" is a web page.', { exact: false })).toExist()
        yield* play.drop(box, { data: { "text/html": "<p>Can virtue be taught?</p>" } })
        yield* play.expect(Locator.text("That is a web page.", { exact: false })).toExist()
        yield* play.expect(box).toHaveValue("")
        yield* play.expect(HtmlLocator.label("Title")).toHaveValue("")
      }).pipe(Effect.provide(api.page))
    }
  )

  it.effect("opens a file picker from a button, the way without a pointer, and keeps a title already typed", () => {
    const api = server(textOnly)
    return Effect.gen(function* () {
      const play = yield* openStudio
      yield* play.click(tab("Texts"))
      yield* play.type(HtmlLocator.label("Title"), "Elements")
      yield* play.click(HtmlLocator.role("button", { name: "Choose a file" }))
      yield* TestFiles.choose([new File([elements], "euclid-book-1.md", { type: "" })])
      yield* TestHost.settle
      yield* play.expect(Locator.text('Read "euclid-book-1.md" into the box.')).toExist()
      yield* play.expect(HtmlLocator.label("Title")).toHaveValue("Elements")
      yield* play.expect(Locator.text("Prop. I.1", { exact: true })).toExist()
    }).pipe(Effect.provide(api.page))
  })
})

describe("publishing from the studio page", () => {
  const copied: Array<string> = []
  beforeEach(() => {
    copied.length = 0
  })
  afterEach(() => void vi.unstubAllGlobals())

  it.effect("lists what changed, refuses public until the rights box is ticked, then sends it", () => {
    const api = server({
      "GET /api/courses/meno": () => Response.json(course),
      "GET /api/courses/meno/sources": () =>
        Response.json({ sources: [source("Republic", at), source("Meno", later)] }),
      "GET /api/catalogue/meno": () => Response.json(details),
      "GET /api/catalogue/meno/counts": () => Response.json({ enrolled: 12, activeThisWeek: 5, finished: 2 }),
      "POST /api/catalogue/meno/publish": () =>
        Response.json({ ...details.course, visibility: "public", version: 2, publishedAt: later })
    })
    return Effect.gen(function* () {
      vi.stubGlobal("navigator", { clipboard: { writeText: async (text: string) => void copied.push(text) } })
      const play = yield* openStudio
      yield* play.click(tab("Publish"))
      yield* play.expect(Locator.text('Renames "Virtue" to "What virtue is".')).toExist()
      yield* play.expect(Locator.text('Adds "Recollection".')).toExist()
      yield* play.expect(Locator.text('Adds the text "Meno".')).toExist()
      yield* play.expect(Locator.text('Adds the text "Republic".')).toBeAbsent()
      yield* play
        .expect(Locator.text("Publishing makes a new version, which never changes after.", { exact: false }))
        .toExist()
      // Totals, each in its own place, and nothing about any one learner.
      yield* play.expect(Locator.text("12", { exact: true })).toExist()
      yield* play.expect(Locator.text("Active this week", { exact: true })).toExist()
      yield* play.expect(Locator.text("Learners' answers, levels and names stay private.", { exact: false })).toExist()
      yield* play.click(HtmlLocator.role("radio", { name: /^Public/ }))
      yield* play.click(button("Publish"))
      yield* play.expect(Locator.text("Tick the box to say you may share every text", { exact: false })).toExist()
      expect(api.sent.filter(({ path }) => path.endsWith("/publish"))).toEqual([])
      yield* play.click(HtmlLocator.role("checkbox", { name: /^I may share every text/ }))
      yield* play.type(HtmlLocator.label("What changed"), "Adds recollection.")
      yield* play.click(button("Publish"))
      // The new route isn't on this server, so the call goes to the catalogue's.
      expect(api.to("/api/courses/meno/publish")).toHaveLength(1)
      expect(api.to("/api/catalogue/meno/publish").map(({ body }) => body)).toEqual([
        { courseId: "meno", visibility: "public", rightsConfirmed: true, summary: "Adds recollection." }
      ])
      yield* play.expect(Locator.text("Version 2 is shared.")).toExist()
      yield* play.click(button("Copy link"))
      expect(copied).toEqual(["https://tutor.test/courses?start=meno"])
      yield* play.expect(Locator.text("Link copied.")).toExist()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(api.page))
  })

  it("lists renamed, added, removed and re-pointed skills", () => {
    const seed = (id: string, name: string, prerequisites: ReadonlyArray<string> = []) => ({
      id: SkillId.make(id),
      name,
      prerequisites: prerequisites.map((p) => SkillId.make(p))
    })
    const before = [seed("a", "A"), seed("b", "B", ["a"]), seed("c", "C")]
    const after = [seed("a", "Alpha"), seed("b", "B"), seed("d", "D", ["b"])]
    expect(skillChanges(before, after)).toEqual([
      'Adds "D".',
      'Removes "C".',
      'Renames "A" to "Alpha".',
      '"B" no longer needs "Alpha".'
    ])
  })
})
