import type { RefUnit } from "../splitters.ts"

/**
 * Markdown by its headings, as the heading scheme cites it (`sec-2.3` is the third paragraph under the second heading),
 * except that a fenced code block is never cut and keeps its lines and spaces. A fence ends at a closing fence of the
 * same kind and at least the same length, or at the end of the text.
 */
const FENCE = /^ {0,3}(`{3,}|~{3,})/
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/

interface Block {
  readonly kind: "prose" | "code" | "heading"
  readonly lines: ReadonlyArray<string>
}

/** Cuts Markdown into headings, prose paragraphs and whole fenced blocks, in one pass over its lines. */
export const markdownBlocks = (markdown: string): ReadonlyArray<Block> => {
  const blocks: Array<Block> = []
  let prose: Array<string> = []
  let fence: { readonly mark: string; readonly lines: Array<string> } | null = null
  const endProse = () => {
    if (prose.some((line) => line.trim() !== "")) blocks.push({ kind: "prose", lines: prose })
    prose = []
  }
  for (const line of markdown.replace(/\r\n?/g, "\n").split("\n")) {
    if (fence !== null) {
      fence.lines.push(line.trimEnd())
      const closing = FENCE.exec(line)?.[1]
      const closes = closing !== undefined && closing[0] === fence.mark[0] && closing.length >= fence.mark.length
      if (closes && line.trim() === closing) {
        blocks.push({ kind: "code", lines: fence.lines })
        fence = null
      }
      continue
    }
    const opening = FENCE.exec(line)?.[1]
    if (opening !== undefined) {
      endProse()
      fence = { mark: opening, lines: [line.trimEnd()] }
    } else if (HEADING.test(line)) {
      endProse()
      blocks.push({ kind: "heading", lines: [line] })
    } else if (line.trim() === "") endProse()
    else prose.push(line)
  }
  endProse()
  if (fence !== null) blocks.push({ kind: "code", lines: fence.lines })
  return blocks
}

const headingText = (line: string): string => HEADING.exec(line)?.[2] ?? line.trim()

const textOf = ({ kind, lines }: Block): string =>
  kind === "code" ? lines.join("\n") : lines.join(" ").replace(/\s+/g, " ").trim()

/** One cited part of a Markdown text, and whether it is code that must keep its lines. */
export interface MarkdownUnit extends RefUnit {
  readonly code: boolean
}

/**
 * Splits Markdown the way {@link splitByHeading} numbers it: what stands before the first heading is `sec-0`, a text
 * without headings is all `sec-1`, and a heading opens its first paragraph. Code blocks are units of their own.
 */
export const splitMarkdown = (markdown: string): ReadonlyArray<MarkdownUnit> => {
  const blocks = markdownBlocks(markdown)
  const units: Array<MarkdownUnit> = []
  let section = blocks.some(({ kind }) => kind === "heading") ? 0 : 1
  let paragraph = 0
  let heading = ""
  const add = (text: string, code: boolean) => {
    paragraph += 1
    units.push({
      ref: `sec-${section}.${paragraph}`,
      text: heading === "" ? text : `${heading}\n${text}`,
      original: null,
      code
    })
    heading = ""
  }
  for (const block of blocks) {
    if (block.kind === "heading") {
      if (heading !== "") add("", false)
      section += 1
      paragraph = 0
      heading = headingText(block.lines[0] ?? "")
    } else add(textOf(block), block.kind === "code")
  }
  if (heading !== "") add("", false)
  return units.map((unit) => ({ ...unit, text: unit.text.replace(/\n$/, "") }))
}

/**
 * The same text written so that the heading scheme, which knows nothing of fences, reads the same places from it: each
 * unit becomes one block with no blank line inside, and a code line that starts with `#` is set in by a space so it
 * isn't read as a heading. The stored passage loses its code's line breaks; its references and words stay the same.
 */
export const markdownAsHeadingText = (markdown: string): string => {
  const out: Array<string> = []
  for (const block of markdownBlocks(markdown)) {
    if (block.kind === "heading") out.push(`# ${headingText(block.lines[0] ?? "")}`)
    else if (block.kind === "prose") out.push(textOf(block))
    else {
      const lines = block.lines
        .filter((line) => line.trim() !== "")
        .map((line) => (/^\s*#/.test(line) ? ` ${line}` : line))
      out.push(lines.join("\n"))
    }
  }
  return out.join("\n\n")
}
