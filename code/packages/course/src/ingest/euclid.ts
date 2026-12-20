import type { RefUnit } from "../splitters.ts"

/**
 * Euclid by his own numbering: `Def. I.15`, `Post. 1`, `C.N. 4`, `Prop. I.47`. A citation needs a place the catalogue
 * can read, so each item is put under a numbered section, the way the heading scheme cites: in Book I, definitions are
 * `sec-1`, postulates `sec-2`, common notions `sec-3` and propositions `sec-4`, so `Prop. I.47` is `sec-4.47`. Books II
 * to XIII have only definitions and propositions: Book b's are `sec-(2b+1)` and `sec-(2b+2)`.
 */
export type EuclidKind = "def" | "post" | "cn" | "prop"

export interface EuclidItem {
  readonly kind: EuclidKind
  readonly book: number
  readonly number: number
}

/** An item of the Elements, with its place as a citation and as Euclid's readers write it. */
export interface EuclidUnit extends RefUnit {
  readonly label: string
  readonly item: EuclidItem
}

export interface EuclidSplit {
  readonly units: ReadonlyArray<EuclidUnit>
  /** Items that came twice, postulates outside Book I and the like, in words. */
  readonly problems: ReadonlyArray<string>
}

const KINDS: ReadonlyArray<readonly [RegExp, EuclidKind]> = [
  [/^def(?:inition)?s?\.?$/i, "def"],
  [/^post(?:ulate)?s?\.?$/i, "post"],
  [/^(?:c\.\s?n\.|common notions?)$/i, "cn"],
  [/^prop(?:osition)?s?\.?$/i, "prop"]
]

const ROMAN: Readonly<Record<string, number>> = { I: 1, V: 5, X: 10, L: 50 }

/** I to XIII, or digits. Null for anything else. */
export const bookNumber = (written: string): number | null => {
  if (/^\d{1,2}$/.test(written)) return Number(written)
  if (!/^[IVXL]{1,6}$/i.test(written)) return null
  const values = Array.from(written.toUpperCase(), (letter) => ROMAN[letter] ?? 0)
  return values.reduce((sum, value, i) => sum + ((values[i + 1] ?? 0) > value ? -value : value), 0)
}

const romanOf = (book: number): string =>
  ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII"][book] ?? String(book)

/**
 * A marker at the start of a line: `[Prop. I.47]`, `Prop. I.47.`, `Proposition 47`, `## Definition I.1`, `[C.N. 1]`.
 * Each part is bounded and the alternatives can't overlap, so a long line costs one pass.
 */
const MARKER =
  /^[ \t]{0,8}(?:#{1,6}[ \t]+)?(\[)?(Def(?:inition)?\.?|Post(?:ulate)?\.?|C\.[ ]?N\.|Common Notion|Prop(?:osition)?\.?)[ \t]{0,4}(?:([IVXL]{1,6}|\d{1,2})\.[ ]?)?(\d{1,3})(\]|[.:])?/i

/** A heading that only names a part of the book, such as `DEFINITIONS.` or `# Book I`: it isn't an item's text. */
const PART_TITLE = /^(?:#{1,6}[ \t]+)?(?:book [ivxl\d]{1,6}|definitions|postulates|common notions|propositions)\.?$/i

const kindOf = (word: string): EuclidKind | null =>
  KINDS.find(([pattern]) => pattern.test(word.replace(/\s+/g, " ")))?.[1] ?? null

const readMarker = (line: string): { readonly item: EuclidItem; readonly length: number } | null => {
  const found = MARKER.exec(line)
  if (found === null) return null
  const [whole, open, word = "", book, number = "", close] = found
  // A bracket opened must be closed, and a bare marker needs a stop or the end of its word after it.
  if (open !== undefined && close !== "]") return null
  if (open === undefined && close === undefined && /\S/.test(line.charAt(whole.length))) return null
  const kind = kindOf(word)
  const inBook = book === undefined ? 1 : bookNumber(book)
  if (kind === null || inBook === null || inBook < 1 || inBook > 13) return null
  return { item: { kind, book: inBook, number: Number(number) }, length: whole.length }
}

/** The section an item is cited under, or null for a postulate or common notion outside Book I. */
export const euclidSection = ({ book, kind }: Pick<EuclidItem, "book" | "kind">): number | null => {
  if (book === 1) return { def: 1, post: 2, cn: 3, prop: 4 }[kind]
  return kind === "def" ? 2 * book + 1 : kind === "prop" ? 2 * book + 2 : null
}

export const euclidRef = (item: EuclidItem): string | null => {
  const section = euclidSection(item)
  return section === null ? null : `sec-${section}.${item.number}`
}

const NAMES = { def: "Def.", post: "Post.", cn: "C.N.", prop: "Prop." } as const

/** How Euclid's readers write an item: `Prop. I.47`, `Post. 1`. */
export const euclidLabel = ({ book, kind, number }: EuclidItem): string =>
  kind === "post" || kind === "cn" ? `${NAMES[kind]} ${number}` : `${NAMES[kind]} ${romanOf(book)}.${number}`

/** The item a citation's place names, when it is one of Euclid's: `sec-4.47` is `Prop. I.47`. */
export const euclidItemAt = (ref: string): EuclidItem | null => {
  const [, section = "", number = ""] = /^sec-(\d{1,2})\.(\d{1,3})$/.exec(ref) ?? []
  const s = Number(section)
  if (s < 1 || s > 28 || number === "") return null
  const bookOne = (["def", "post", "cn", "prop"] as const)[s - 1]
  if (bookOne !== undefined) return { kind: bookOne, book: 1, number: Number(number) }
  return { kind: s % 2 === 1 ? "def" : "prop", book: Math.floor((s - 1) / 2), number: Number(number) }
}

const tidy = (lines: ReadonlyArray<string>): string =>
  lines
    .join("\n")
    .split(/\n[ \t]*\n/)
    .map((paragraph) => paragraph.replace(/\s+/g, " ").trim())
    .filter((paragraph) => paragraph !== "")
    .join("\n")

/**
 * Splits the Elements at the markers that open each item. A marker counts only at the start of a line, so the
 * justifications Heath prints in a proof, `[Post. 1]` or `[I. 46]`, stay in its text. What comes before the first
 * marker, and lines that only name a part of the book, are left out.
 */
export const splitEuclid = (text: string): EuclidSplit => {
  const units: Array<EuclidUnit> = []
  const problems: Array<string> = []
  const seen = new Set<string>()
  let open: { readonly item: EuclidItem; readonly lines: Array<string> } | null = null
  const close = () => {
    if (open === null) return
    const { item, lines } = open
    const ref = euclidRef(item)
    const label = euclidLabel(item)
    if (ref === null) problems.push(`${label} is in Book ${romanOf(item.book)}, and only Book I has postulates.`)
    else if (seen.has(ref)) problems.push(`${label} comes twice. The first is kept.`)
    else {
      seen.add(ref)
      units.push({ ref, label, item, text: tidy(lines), original: null })
    }
  }
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const marker = readMarker(line)
    if (marker !== null) {
      close()
      open = { item: marker.item, lines: [line.slice(marker.length)] }
    } else if (open !== null && !PART_TITLE.test(line.trim())) open.lines.push(line)
  }
  close()
  const kept = units.filter(({ text: words }) => words !== "")
  if (kept.length === 0 && text.trim() !== "") {
    problems.push(
      "Nothing in it is numbered: start each item on its own line with a mark such as [Def. I.1] or [Prop. I.47]."
    )
  }
  return { units: kept, problems }
}

const TITLES = { def: "Definitions", post: "Postulates", cn: "Common Notions", prop: "Propositions" } as const

const titleOf = (section: number): string => {
  const item = euclidItemAt(`sec-${section}.1`)
  if (item === null) return `Section ${section}`
  return item.book === 1 ? TITLES[item.kind] : `${TITLES[item.kind]} of Book ${romanOf(item.book)}`
}

/**
 * The same items as Markdown the heading scheme splits back into the same places: a heading for every section up to
 * the last, and each item as one paragraph, numbered by where it stands. That only holds when no number is missing, so
 * a gap is a problem rather than a silently wrong citation.
 */
export const euclidAsHeadingText = (
  units: ReadonlyArray<EuclidUnit>
): { readonly text: string; readonly problems: ReadonlyArray<string> } => {
  const sections = new Map<number, Array<EuclidUnit>>()
  for (const unit of units) {
    const section = euclidSection(unit.item)
    if (section !== null) sections.set(section, [...(sections.get(section) ?? []), unit])
  }
  const last = Math.max(0, ...sections.keys())
  const problems: Array<string> = []
  const blocks: Array<string> = []
  for (let section = 1; section <= last; section++) {
    const items = (sections.get(section) ?? []).toSorted((a, b) => a.item.number - b.item.number)
    items.forEach(({ item, label }, i) => {
      if (item.number !== i + 1) problems.push(`${label} is item ${i + 1} of its section: one before it is missing.`)
    })
    blocks.push(`# ${titleOf(section)}`, ...items.map(({ text }) => text))
  }
  return { text: blocks.join("\n\n"), problems: Array.from(new Set(problems)) }
}
