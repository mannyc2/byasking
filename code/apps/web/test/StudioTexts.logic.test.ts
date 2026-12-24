import { describe, expect, it } from "vitest"
import { storedText } from "@tutor/core/corpus/markings"
import { splitByHeading } from "@tutor/core/corpus/splitters"
import {
  detailsFrom,
  fileRefusal,
  guessSplitter,
  LONG_UNIT,
  MOST_FILE_BYTES,
  openingOf,
  previewSplit,
  splitWords,
  textProblem,
  titleFromFile,
  withDropped
} from "../src/studio/texts.logic.ts"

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

describe("reading a file", () => {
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
})

describe("what a text is", () => {
  it("takes the title from the text, or from its file, and never with brackets that would end a citation", () => {
    const read = { title: "Meno [1871]", author: "Plato", translator: "Jowett", edition: "", licence: "" }
    expect(detailsFrom(read, "x.txt")).toEqual({ title: "Meno 1871", translator: "Jowett", edition: "", licence: "" })
    expect(detailsFrom(null, "Republic.txt").title).toBe("Republic")
    expect(detailsFrom(null, null).title).toBe("")
  })

  it("sends only the opening to be read, and nothing when there are no words", () => {
    expect(openingOf(`\n\n${"a".repeat(9_000)}`)).toHaveLength(6_000)
    expect(openingOf(" \n ")).toBeNull()
  })

  it("says how it will be cited, and what still stands in the way of adding it", () => {
    const preview = previewSplit("stephanus", meno)
    expect(splitWords("stephanus", preview)).toBe("2 passages, cited by Stephanus page")
    const details = { title: "Meno", translator: "", edition: "", licence: "Public domain" }
    expect(textProblem(meno, details, preview, [])).toBeNull()
    expect(textProblem(meno, { ...details, title: " " }, preview, [])).toBe("Give it a title. Citations name it.")
    expect(textProblem(meno, { ...details, licence: "" }, preview, [])).toBe("Say why this course can use it.")
    expect(textProblem(meno, { ...details, title: "[Meno]" }, preview, [])).toMatch(/square brackets/)
  })
})
