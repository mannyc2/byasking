/** Who someone is, at a glance: their initials in a circle. Their name is always near it, or is its label. */
export interface AvatarOptions {
  /** "Ada Lovelace". */
  readonly name: string
  readonly size?: "small" | "regular" | "large"
}

/** A word's first letter. By code point, so a letter outside the basic plane isn't cut in half. */
const first = (word = ""): string =>
  String.fromCodePoint(word.codePointAt(0) ?? 0x20)
    .trim()
    .toUpperCase()

/** The first letters of the first and last names, or the one letter there is. */
export const initials = (name: string): string => {
  const words = name.split(/[\s._-]+/).filter((word) => word !== "")
  return words.length > 1 ? first(words[0]) + first(words.at(-1)) : first(words[0])
}
