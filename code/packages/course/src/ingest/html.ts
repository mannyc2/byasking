/**
 * HTML to plain text, read once from left to right. Nothing here is a regular expression over the page, so a hostile
 * page costs time in proportion to its length and no more: tags are found with `indexOf`, and the contents of
 * `script`, `style` and the like are skipped to their closing tag the same way. Headings come out as Markdown headings,
 * blocks as paragraphs, and `pre` as a fenced block, so the Markdown splitter can take it from there.
 */

/** Elements whose contents are never text a reader sees. */
const SKIPPED = new Set([
  "script",
  "style",
  "noscript",
  "template",
  "head",
  "svg",
  "math",
  "iframe",
  "object",
  "canvas"
])

/** Elements that start a new paragraph where they open and where they close. */
const BLOCKS = new Set(
  "p div section article aside header footer main nav blockquote li ul ol dl dt dd table thead tbody tr td th figure figcaption hr address details summary body html".split(
    " "
  )
)

const NAMED: Readonly<Record<string, string>> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  mdash: "—",
  ndash: "–",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
  middot: "·",
  sect: "§",
  para: "¶",
  shy: "",
  copy: "©"
}

/** The longest entity read: `&hellip;` and `&#x1F600;` fit, so a stray `&` never makes the reader look far. */
const ENTITY_LIMIT = 12

const codePointOf = (digits: string, radix: number): string => {
  const code = Number.parseInt(digits, radix)
  return Number.isInteger(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
    ? String.fromCodePoint(code)
    : "\uFFFD"
}

/** Decodes the character references in a run of text. One that isn't known is left as it was written. */
export const decodeEntities = (text: string): string => {
  let out = ""
  let at = 0
  while (at < text.length) {
    const amp = text.indexOf("&", at)
    if (amp === -1) break
    out += text.slice(at, amp)
    const semi = text.indexOf(";", amp + 1)
    const name = semi === -1 || semi - amp > ENTITY_LIMIT ? null : text.slice(amp + 1, semi)
    const decoded =
      name === null
        ? null
        : /^#x[0-9a-f]{1,6}$/i.test(name)
          ? codePointOf(name.slice(2), 16)
          : /^#\d{1,7}$/.test(name)
            ? codePointOf(name.slice(1), 10)
            : (NAMED[name.toLowerCase()] ?? null)
    out += decoded ?? "&"
    at = decoded === null ? amp + 1 : semi + 1
  }
  return out + text.slice(at)
}

interface Tag {
  readonly name: string
  readonly closing: boolean
  /** Where the text after the tag starts. */
  readonly end: number
}

/** The tag that opens at `at`, reading quoted attribute values whole so a `>` inside one doesn't end it. */
const readTag = (html: string, at: number): Tag => {
  let i = at + 1
  const closing = html.charAt(i) === "/"
  if (closing) i += 1
  const start = i
  while (i < html.length && /[A-Za-z0-9-]/.test(html.charAt(i))) i += 1
  const name = html.slice(start, i).toLowerCase()
  let quote = ""
  while (i < html.length) {
    const character = html.charAt(i)
    if (quote !== "") {
      if (character === quote) quote = ""
    } else if (character === '"' || character === "'") quote = character
    else if (character === ">") break
    i += 1
  }
  return { name, closing, end: Math.min(i + 1, html.length) }
}

/** What has been read so far: finished paragraphs, the one being read, and a preformatted block when inside one. */
class Reading {
  readonly paragraphs: Array<string> = []
  private words = ""
  private code: Array<string> | null = null

  text(raw: string) {
    if (this.code !== null) this.code.push(decodeEntities(raw))
    else this.words += decodeEntities(raw).replace(/\s+/g, " ")
  }

  /** Ends the paragraph being read, and starts the next with `lead`. */
  block(lead = "") {
    const words = this.words.replace(/\s+/g, " ").trim()
    if (words !== "" && !/^#{1,6}$/.test(words)) this.paragraphs.push(words)
    this.words = lead
  }

  pre(opening: boolean) {
    if (opening && this.code === null) {
      this.block()
      this.code = []
    } else if (!opening && this.code !== null) {
      const lines = this.code.join("").replace(/^\n|\n+$/g, "")
      if (lines.trim() !== "") this.paragraphs.push(`\`\`\`\n${lines}\n\`\`\``)
      this.code = null
    }
  }

  lineBreak() {
    if (this.code !== null) this.code.push("\n")
    else this.words += " "
  }
}

/** The text a reader sees in a page, as Markdown: headings, paragraphs and fenced preformatted blocks. */
export const htmlToText = (html: string): string => {
  const lower = html.toLowerCase()
  const reading = new Reading()
  let at = 0
  while (at < html.length) {
    const open = html.indexOf("<", at)
    reading.text(html.slice(at, open === -1 ? html.length : open))
    if (open === -1) break
    const next = html.charAt(open + 1)
    if (lower.startsWith("<!--", open)) {
      const end = html.indexOf("-->", open + 4)
      at = end === -1 ? html.length : end + 3
    } else if (next === "!" || next === "?") {
      // A declaration such as `<!DOCTYPE html>`.
      const end = html.indexOf(">", open)
      at = end === -1 ? html.length : end + 1
    } else if (!/[A-Za-z/]/.test(next)) {
      // A `<` that opens no tag, as in `a < b`.
      reading.text("<")
      at = open + 1
    } else {
      const tag = readTag(html, open)
      at = tag.end
      if (SKIPPED.has(tag.name) && !tag.closing) {
        const end = lower.indexOf(`</${tag.name}`, at)
        at = end === -1 ? html.length : readTag(html, end).end
      } else if (/^h[1-6]$/.test(tag.name)) {
        reading.block(tag.closing ? "" : `${"#".repeat(Number(tag.name.charAt(1)))} `)
      } else if (tag.name === "pre") reading.pre(!tag.closing)
      else if (tag.name === "br") reading.lineBreak()
      else if (BLOCKS.has(tag.name)) reading.block()
    }
  }
  reading.pre(false)
  reading.block()
  return reading.paragraphs.join("\n\n")
}
