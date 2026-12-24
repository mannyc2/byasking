/** References into a source: what "Meno 82b" names, its contents, and where words stand in it. */

/** A part of a source that can be cited, such as Meno 82b. */
export interface RefUnit {
  /** "82b", or for a text with headings the numbers of its headings and paragraph: "2.3". */
  readonly ref: string
  /** A line break inside it starts a new paragraph. */
  readonly text: string
  /** The heading it sits under, in a text that has them. */
  readonly heading?: string
}

/** Part of a unit, as offsets into its text. */
export interface RefSpan {
  readonly ref: string
  readonly start: number
  readonly end: number
}

/** The first and last unit of a passage. One unit is both. */
export interface RefRange {
  readonly from: string
  readonly to: string
}

/** "82" holds 82a to 82e, and "2" holds 2.1 and what follows. */
const holds = (place: string, ref: string): boolean =>
  ref === place || (ref.startsWith(place) && /^\d+(?:\.\d+)*$/.test(place) && /^[a-e.]/.test(ref.slice(place.length)))

/** The units of a passage, or none when either end isn't in the text. */
export const unitsIn = (units: ReadonlyArray<RefUnit>, { from, to }: RefRange): ReadonlyArray<RefUnit> => {
  const first = units.findIndex((unit) => holds(from, unit.ref))
  const last = units.findLastIndex((unit) => holds(to, unit.ref))
  return first === -1 ? [] : units.slice(first, last + 1)
}

/** The unit a learner means by what they typed: "82B", "Meno 82b", or "82" for the first on that page. */
export const findRef = (units: ReadonlyArray<RefUnit>, typed: string): string | undefined => {
  const place = /\S+$/.exec(typed.trim().toLowerCase())?.[0]
  return place === undefined ? undefined : units.find((unit) => holds(place, unit.ref))?.ref
}

/** A passage in words: "82b", or "82b to 82d". */
export const rangeWords = ({ from, to }: RefRange): string => (from === to ? from : `${from} to ${to}`)

export interface RefSection extends RefRange {
  readonly title: string
  readonly units: ReadonlyArray<RefUnit>
}

/** A text's contents: its headings, or the Stephanus pages of one that has none. */
export const sectionsOf = (units: ReadonlyArray<RefUnit>): ReadonlyArray<RefSection> => {
  const groups = new Map<string, Array<RefUnit>>()
  for (const unit of units) {
    const key = unit.ref.replace(/[a-e]$|\.?\d+$/, "")
    const group = groups.get(key)
    if (group === undefined) groups.set(key, [unit])
    else group.push(unit)
  }
  return Array.from(groups, ([key, group]) => {
    const [from, to] = [group[0]?.ref ?? key, group.at(-1)?.ref ?? key]
    return { title: group[0]?.heading ?? (key === "" ? "Beginning" : `Page ${key}`), from, to, units: group }
  })
}

/** Quotes, dashes, capitals and spacing differ between a source and someone quoting it. The words may not. */
const alike = (char: string): string => {
  if (/\s/.test(char)) return " "
  if (/[“”„«»]/.test(char)) return '"'
  if (/[‘’‚]/.test(char)) return "'"
  if (/[‐-―]/.test(char)) return "-"
  const lower = char.toLowerCase()
  return lower.length === char.length ? lower : char
}

/** A text as it's compared, with one space for any gap, and where each character of that stands in the original. */
const comparable = (text: string): { readonly text: string; readonly at: ReadonlyArray<number> } => {
  let compared = ""
  const at: Array<number> = []
  for (let i = 0; i < text.length; i++) {
    const char = alike(text.charAt(i))
    if (char === " " && compared.endsWith(" ")) continue
    compared += char
    at.push(i)
  }
  return { text: compared, at }
}

const isWord = (char: string | undefined): boolean => char !== undefined && /[\p{L}\p{N}]/u.test(char)

/** Where `words` stand whole at or after `from`, so "art" isn't found in "part". */
const findWhole = (text: string, words: string, from: number): number => {
  for (let at = text.indexOf(words, from); at !== -1; at = text.indexOf(words, at + 1)) {
    const startsMidWord = isWord(words[0]) && isWord(text[at - 1])
    const endsMidWord = isWord(words.at(-1)) && isWord(text[at + words.length])
    if (!startsMidWord && !endsMidWord) return at
  }
  return -1
}

/** A quote's parts. "…" leaves something out, and the marks and full stop around a quote are the quoter's. */
const partsOf = (quote: string): ReadonlyArray<string> =>
  comparable(quote)
    .text.split(/\[?(?:…|\.\.\.)\]?/)
    .map((part) => part.replace(/^[\s"']+|[\s"'.,;:]+$/g, ""))
    .filter((part) => part !== "")

/** Where `words` stand in a unit, or nothing when they don't. Of words with a "…" in them, it's the first part. */
export const spanIn = ({ ref, text }: RefUnit, words: string): RefSpan | undefined => {
  const source = comparable(text)
  let from = 0
  let first: RefSpan | undefined
  for (const part of partsOf(words)) {
    const found = findWhole(source.text, part, from)
    if (found === -1) return undefined
    from = found + part.length
    first ??= { ref, start: source.at[found] ?? 0, end: (source.at[from - 1] ?? 0) + 1 }
  }
  return first
}

/** All of a unit, which is what selecting it highlights. */
export const wholeUnit = ({ ref, text }: RefUnit): RefSpan => ({ ref, start: 0, end: text.length })
