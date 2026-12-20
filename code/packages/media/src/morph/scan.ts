/**
 * Where a piece of code ends. Each function takes the place a piece starts and gives the place after it, reading
 * forward once and never going back, so no input can make it slow. A piece that never closes ends with its line, or
 * with the code when its language lets it run on.
 */
import type { TokenKind } from "@tutor/design-system/options"
import type { MorphLanguage } from "./schema.ts"

export interface Scanned {
  readonly end: number
  readonly kind: TokenKind
}

const ID_START = /[\p{L}_$]/u
const ID_PART = /[\p{L}\p{N}\p{M}_$]/u
const DIGIT = /[0-9]/

/** The whole character at a place, so half of a pair is never left behind. */
export const charAt = (code: string, at: number): string => {
  const point = code.codePointAt(at)
  return point === undefined ? "" : String.fromCodePoint(point)
}
export const startsName = (char: string): boolean => char !== "" && ID_START.test(char)
export const isDigit = (char: string | undefined): boolean => char !== undefined && DIGIT.test(char)

export const nameEnd = (code: string, from: number): number => {
  let at = from
  for (let char = charAt(code, at); char !== "" && ID_PART.test(char); char = charAt(code, at)) at += char.length
  return at
}

export const spaceEnd = (code: string, from: number): number => {
  let at = from
  while (at < code.length && code[at] !== "\n" && /\s/.test(charAt(code, at))) at++
  return at
}

/** `1_000n`, `0xFF`, `1.5e-3`, `2u32`. In Rust's `0..5` the number is only `0`. */
export const numberEnd = (code: string, from: number): number => {
  const based = /^0[xXbBoO]/.test(code.slice(from, from + 2))
  let at = from
  for (;;) {
    const char = charAt(code, at)
    const signed = !based && (char === "+" || char === "-") && /[eE]/.test(code[at - 1] ?? "") && isDigit(code[at + 1])
    const inside = signed || (char === "." && isDigit(code[at + 1])) || (char !== "" && ID_PART.test(char))
    if (!inside) return at
    at += char.length
  }
}

export const lineEnd = (code: string, from: number): number => {
  const end = code.indexOf("\n", from)
  return end === -1 ? code.length : end
}

export const blockCommentEnd = (code: string, from: number, nests: boolean): number => {
  let depth = 1
  let at = from + 2
  while (at < code.length) {
    if (code.startsWith("*/", at)) {
      at += 2
      if (--depth === 0) return at
    } else if (nests && code.startsWith("/*", at)) {
      depth++
      at += 2
    } else at++
  }
  return at
}

/** Up to and with `close`. A backslash keeps the next character in, and a string on one line can't outlive it. */
const closing = (code: string, from: number, close: string, o: { escapes: boolean; multiline: boolean }): number => {
  let at = from
  while (at < code.length) {
    if (o.escapes && code[at] === "\\") at += 2
    else if (code.startsWith(close, at)) return at + close.length
    else if (!o.multiline && code[at] === "\n") return at
    else at++
  }
  return code.length
}

/** SQL's own: a quote written twice is one quote inside the string. */
const doubledQuoteEnd = (code: string, from: number, quote: string): number => {
  let at = from
  while (at < code.length) {
    if (code[at] !== quote) at++
    else if (code[at + 1] === quote) at += 2
    else return at + 1
  }
  return code.length
}

/** A stretch of a template literal, from inside it to its closing backtick or the next `${`. */
export const templateEnd = (code: string, from: number): { readonly end: number; readonly opens: boolean } => {
  let at = from
  while (at < code.length) {
    if (code[at] === "\\") at += 2
    else if (code[at] === "`") return { end: at + 1, opens: false }
    else if (code.startsWith("${", at)) return { end: at, opens: true }
    else at++
  }
  return { end: code.length, opens: false }
}

/** A regular expression with its flags, or undefined when the slash has no partner on its line. */
export const regexEnd = (code: string, from: number): number | undefined => {
  let inClass = false
  for (let at = from + 1; at < code.length && code[at] !== "\n"; at++) {
    const char = code[at]
    if (char === "\\") at++
    else if (char === "[") inClass = true
    else if (char === "]") inClass = false
    else if (char === "/" && !inClass) return nameEnd(code, at + 1)
  }
  return undefined
}

const string = (end: number): Scanned => ({ end, kind: "string" })
const line = { escapes: true, multiline: false }
const block = { escapes: true, multiline: true }
const raw = { escapes: false, multiline: true }

const pythonString = (code: string, from: number): Scanned | undefined => {
  let at = from
  while (at < from + 2 && /[rbuf]/i.test(code[at] ?? "")) at++
  const quote = code[at]
  if (quote !== '"' && quote !== "'") return undefined
  const triple = quote.repeat(3)
  // A backslash keeps a quote from closing even a raw string.
  return string(code.startsWith(triple, at) ? closing(code, at + 3, triple, block) : closing(code, at + 1, quote, line))
}

/** A character such as `'a'` or `'\n'`, told apart from a lifetime such as `'a`. */
const rustQuote = (code: string, from: number): Scanned | undefined => {
  if (code[from + 1] === "\\") return string(closing(code, from + 1, "'", line))
  const char = charAt(code, from + 1)
  if (char !== "" && code[from + 1 + char.length] === "'") return string(from + 2 + char.length)
  return startsName(char) ? { end: nameEnd(code, from + 1), kind: "name" } : undefined
}

const rustString = (code: string, from: number): Scanned | undefined => {
  if (code[from] === "'") return rustQuote(code, from)
  let at = from
  if (code[at] === "b" || code[at] === "c") at++
  if (code[at] === "'" && code[from] === "b") return rustQuote(code, at)
  if (code[at] === '"') return string(closing(code, at + 1, '"', block))
  if (code[at] !== "r") return undefined
  let hashes = 0
  while (code[at + 1 + hashes] === "#") hashes++
  return code[at + 1 + hashes] === '"'
    ? string(closing(code, at + 2 + hashes, `"${"#".repeat(hashes)}`, raw))
    : undefined
}

const sqlString = (code: string, from: number): Scanned | undefined => {
  if (code[from] === "'") return string(doubledQuoteEnd(code, from + 1, "'"))
  // What's in double quotes is a name.
  if (code[from] === '"') return { end: doubledQuoteEnd(code, from + 1, '"'), kind: "name" }
  if (code[from] !== "$" || isDigit(code[from + 1])) return undefined
  let at = from + 1
  while (/\w/.test(code[at] ?? "")) at++
  return code[at] === "$" ? string(closing(code, at + 1, code.slice(from, at + 1), raw)) : undefined
}

const goString = (code: string, from: number): Scanned | undefined => {
  const quote = code[from]
  if (quote === "`") return string(closing(code, from + 1, "`", raw))
  return quote === '"' || quote === "'" ? string(closing(code, from + 1, quote, line)) : undefined
}

/** A template literal isn't here: it can hold code, so the tokenizer follows it. */
const scriptString = (code: string, from: number): Scanned | undefined => {
  const quote = code[from]
  return quote === '"' || quote === "'" ? string(closing(code, from + 1, quote, line)) : undefined
}

/** The string that starts here, by the language's own rules, if one does. */
export const strings: Readonly<Record<MorphLanguage, (code: string, from: number) => Scanned | undefined>> = {
  typescript: scriptString,
  javascript: scriptString,
  python: pythonString,
  rust: rustString,
  go: goString,
  sql: sqlString,
  plain: () => undefined
}
