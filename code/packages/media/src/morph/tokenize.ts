/**
 * Splits code into the design system's token kinds, with no highlighter to load: the same code gives the same tokens on
 * the server, in a browser, on a phone and in a terminal. Nothing is lost, so the tokens joined are the code again.
 */
import type { TokenKind } from "@tutor/design-system/options"
import { type Grammar, grammars } from "./grammar.ts"
import {
  blockCommentEnd,
  charAt,
  isDigit,
  lineEnd,
  nameEnd,
  numberEnd,
  regexEnd,
  spaceEnd,
  startsName,
  strings,
  templateEnd
} from "./scan.ts"
import type { MorphLanguage } from "./schema.ts"

/** One run of code of one kind. Numbers, punctuation and space are `plain`. */
export interface CodeToken {
  readonly kind: TokenKind
  readonly text: string
}

const isScript = (language: MorphLanguage): boolean => language === "typescript" || language === "javascript"

/** Words a division can follow, which other keywords can't. */
const VALUES = new Set(["this", "super", "null", "true", "false", "undefined"])

/** After a value a slash divides. After anything else it opens a regular expression. */
const endsValue = (last: CodeToken | undefined): boolean => {
  if (last === undefined) return false
  if (last.kind === "keyword") return VALUES.has(last.text)
  return last.kind !== "plain" || /^(?:[)\]}]|\.?[0-9])/.test(last.text)
}

/** Python's are keywords only where a statement starts. TypeScript's are names before whatever a name comes before. */
const isContextual = (language: MorphLanguage, code: string, end: number, opensLine: boolean): boolean => {
  const gap = spaceEnd(code, end)
  const next = code[gap] ?? "\n"
  return language === "python"
    ? opensLine && gap > end && !/[=.,):\n]/.test(next)
    : !/[:,().=;}\]?\n+*/<>&|%-]/.test(next)
}

/** The smallest runs there are: a name, a number, a string, a stretch of space, one mark of punctuation. */
export const lex = (code: string, language: MorphLanguage): ReadonlyArray<CodeToken> => {
  const grammar: Grammar = grammars[language]
  const script = isScript(language)
  const out: Array<CodeToken> = []
  /** For each template literal we're inside the code of, how many braces that code has open. */
  const templates: Array<number> = []
  let at = 0
  /** The last thing that isn't space or a comment. */
  let last: CodeToken | undefined
  /** Nothing but space has come yet on this line. */
  let opensLine = true
  /** No slash before here opens a regular expression: one on this line already found no partner. */
  let noRegexBefore = 0

  const emit = (kind: TokenKind, end: number) => {
    const token = { kind, text: code.slice(at, end) }
    out.push(token)
    if (token.text === "\n") opensLine = true
    else if (token.text.trim() !== "") opensLine = false
    if (kind !== "comment" && token.text.trim() !== "") last = token
    at = end
  }
  const template = (from: number) => {
    const { end, opens } = templateEnd(code, from)
    if (end > at) emit("string", end)
    if (opens) {
      emit("plain", at + 2)
      templates.push(0)
    }
  }
  const word = () => {
    const end = nameEnd(code, at)
    const text = code.slice(at, end)
    const said = grammar.ignoresCase ? text.toUpperCase() : text
    // What follows a dot is a member, unless the dot is the last of a spread's three.
    const member = last?.text === "." && code[at - 1] === "." && code[at - 2] !== "." && text !== "await"
    const reserved = grammar.keywords.has(said)
      ? !member
      : grammar.contextual.has(said) && !member && isContextual(language, code, end, opensLine)
    // A generator's star belongs to its word: `function*`, `yield*`.
    const starred = reserved && script && code[end] === "*" && (text === "function" || text === "yield")
    emit(reserved ? "keyword" : language === "plain" ? "plain" : "name", starred ? end + 1 : end)
  }

  /** One mark: a slash that opens a regular expression takes all of it, and a brace is counted in a template's code. */
  const mark = (char: string) => {
    if (script && char === "/" && !endsValue(last)) {
      const regex = at >= noRegexBefore ? regexEnd(code, at) : undefined
      if (regex !== undefined) return emit("string", regex)
      noRegexBefore = lineEnd(code, at)
    }
    const depth = templates.at(-1)
    if (depth !== undefined && (char === "{" || char === "}")) {
      templates[templates.length - 1] = depth + (char === "{" ? 1 : -1)
    }
    emit("plain", at + char.length)
  }
  /** The end of the comment that starts here, if one does. */
  const commentEnd = (): number | undefined => {
    if (grammar.lineComment !== undefined && code.startsWith(grammar.lineComment, at)) return lineEnd(code, at)
    if (grammar.blockComment === undefined || !code.startsWith("/*", at)) return undefined
    return blockCommentEnd(code, at, grammar.blockComment === "nested")
  }
  const next = () => {
    const space = spaceEnd(code, at)
    if (space > at) return emit("plain", space)
    const comment = commentEnd()
    if (comment !== undefined) return emit("comment", comment)
    const scanned = strings[language](code, at)
    if (scanned !== undefined) return emit(scanned.kind, scanned.end)
    const char = charAt(code, at)
    if (script && char === "`") return template(at + 1)
    if (templates.at(-1) === 0 && char === "}") {
      templates.pop()
      emit("plain", at + 1)
      return template(at)
    }
    if (isDigit(char) || (char === "." && isDigit(code[at + 1]))) return emit("plain", numberEnd(code, at))
    return startsName(char) ? word() : mark(char)
  }

  while (at < code.length) next()
  return out
}

/** Plain runs side by side draw the same as one. */
const merged = (tokens: ReadonlyArray<CodeToken>): ReadonlyArray<CodeToken> => {
  const out: Array<CodeToken> = []
  for (const token of tokens) {
    const before = out.at(-1)
    if (before?.kind === "plain" && token.kind === "plain") {
      out[out.length - 1] = { kind: "plain", text: before.text + token.text }
    } else out.push(token)
  }
  return out
}

/** Code as tokens. One that runs over several lines, such as a block comment, is one token. */
export const tokenize = (code: string, language: MorphLanguage): ReadonlyArray<CodeToken> => merged(lex(code, language))

/** The smallest runs of each line, with a comment or string that spans lines cut at each break. */
export const lexLines = (
  lines: ReadonlyArray<string>,
  language: MorphLanguage
): ReadonlyArray<ReadonlyArray<CodeToken>> => {
  const out: Array<Array<CodeToken>> = [[]]
  for (const { kind, text } of lex(lines.join("\n"), language)) {
    text.split("\n").forEach((piece, i) => {
      if (i > 0) out.push([])
      if (piece !== "") out.at(-1)?.push({ kind, text: piece })
    })
  }
  return out
}

/** Each line's tokens. The lines are read together, so a comment opened on one is still open on the next. */
export const tokenizeLines = (
  lines: ReadonlyArray<string>,
  language: MorphLanguage
): ReadonlyArray<ReadonlyArray<CodeToken>> => lexLines(lines, language).map(merged)
