import { describe, expect, it } from "@effect/vitest"
import { splitSource } from "../src/index.ts"
import { MENO_SOURCE } from "./meno.ts"

const refs = (units: ReadonlyArray<{ readonly ref: string }>) => units.map(({ ref }) => ref)
const alone = (ref: string, text: string) => ({ ref, text, original: null })

describe("splitSource, by Stephanus page", () => {
  it("splits Jowett's Meno at every section from 80d to 82e", () => {
    const units = splitSource("stephanus", MENO_SOURCE.text)
    expect(refs(units)).toEqual(["80d", "80e", "81a", "81b", "81c", "81d", "81e", "82a", "82b", "82c", "82d", "82e"])
    expect(units[0]?.text).toMatch(/^And now I know not what virtue is, and you seem/)
    expect(units[1]?.text).toMatch(
      /^SOCRATES: I know, Meno, what you mean; .* to enquire \(Compare Aristot\. Post\. Anal\.\)\.$/
    )
    expect(units.at(-1)?.text).toMatch(/Observe him while he recalls the steps in regular order\.$/)
  })

  it("reads a page mark followed by bare letters", () => {
    expect(splitSource("stephanus", "[80] one [b] two [81] three [c] four")).toEqual([
      alone("80a", "one"),
      alone("80b", "two"),
      alone("81a", "three"),
      alone("81c", "four")
    ])
  })

  it("leaves a footnote's number in the text, and what stands before the first mark out", () => {
    expect(splitSource("stephanus", "Title page. [80d] He said [12] so. [80c] Still the same. [80e] Next.")).toEqual([
      alone("80d", "He said [12] so. [80c] Still the same."),
      alone("80e", "Next.")
    ])
    expect(splitSource("stephanus", "No marks at all.")).toEqual([])
  })

  it("keeps the original beside the translation, part by part, only when asked", () => {
    const text = "[80d] And now I know not what virtue is. [80e] I know, Meno, what you mean. [81a] Is it not sound?"
    const original = "[80d] καὶ νῦν περὶ ἀρετῆς ὃ ἔστιν ἐγὼ μὲν οὐκ οἶδα [80e] μανθάνω οἷον βούλει λέγειν, ὦ Μένων."
    expect(splitSource("stephanus", text, { includeOriginal: true, original })).toEqual([
      {
        ref: "80d",
        text: "And now I know not what virtue is.",
        original: "καὶ νῦν περὶ ἀρετῆς ὃ ἔστιν ἐγὼ μὲν οὐκ οἶδα"
      },
      { ref: "80e", text: "I know, Meno, what you mean.", original: "μανθάνω οἷον βούλει λέγειν, ὦ Μένων." },
      alone("81a", "Is it not sound?")
    ])
    expect(splitSource("stephanus", text, { original }).map((unit) => unit.original)).toEqual([null, null, null])
  })
})

describe("splitSource, by Bekker line", () => {
  it("splits at columns and lines, and counts on within a column", () => {
    const text = "[1094a1] Every art and every inquiry [5] aims at some good. [1094b] The end of politics [5] is noble."
    expect(splitSource("bekker", text)).toEqual([
      alone("1094a1", "Every art and every inquiry"),
      alone("1094a5", "aims at some good."),
      alone("1094b", "The end of politics"),
      alone("1094b5", "is noble.")
    ])
  })

  it("takes a bare number that isn't a fifth line, or goes backwards, for a footnote", () => {
    expect(refs(splitSource("bekker", "[3] before [1094a1] one [3] two [10] three [5] four"))).toEqual([
      "1094a1",
      "1094a10"
    ])
  })

  it("aligns the Greek by line", () => {
    const original = "[1094a1] πᾶσα τέχνη"
    expect(splitSource("bekker", "[1094a1] Every art", { includeOriginal: true, original })).toEqual([
      { ref: "1094a1", text: "Every art", original: "πᾶσα τέχνη" }
    ])
  })
})

describe("splitSource, by heading", () => {
  it("numbers paragraphs under each heading, and opens the first with it", () => {
    const text = "A preface.\n\n# Book One\nFirst paragraph,\nstill the first.\n\nSecond.\n\n## On habit\n\nThird."
    expect(splitSource("heading", text)).toEqual([
      alone("sec-0.1", "A preface."),
      alone("sec-1.1", "Book One\nFirst paragraph, still the first."),
      alone("sec-1.2", "Second."),
      alone("sec-2.1", "On habit\nThird.")
    ])
  })

  it("falls back to paragraphs when there are no headings", () => {
    expect(splitSource("heading", "One.\n\nTwo.\n \nThree.")).toEqual([
      alone("sec-1.1", "One."),
      alone("sec-1.2", "Two."),
      alone("sec-1.3", "Three.")
    ])
    expect(splitSource("heading", " \n\n ")).toEqual([])
  })

  it("aligns an original with the same headings and paragraphs", () => {
    const units = splitSource("heading", "# One\n\nHello.", { includeOriginal: true, original: "# Un\n\nBonjour." })
    expect(units).toEqual([{ ref: "sec-1.1", text: "One\nHello.", original: "Un\nBonjour." }])
  })
})
