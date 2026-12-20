import type { AuthoredBeat } from "../../studio/beatPayload.ts"

type CodeWalk = Extract<AuthoredBeat["scene"], { readonly _tag: "CodeWalk" }>
type CodeLine = CodeWalk["lines"][number]
type Token = CodeLine["tokens"][number]
type Signal = NonNullable<CodeLine["signal"]>

const KEYWORDS = new Set(["define", "lambda", "if", "let", "set!", "cond", "else", "begin"])
// One token at a time, each alternative linear: spaces, a comment to the end of the line, a string, a bracket or quote,
// or a run of anything else.
const TOKEN = /(\s+)|(;.*)|("(?:[^"\\]|\\.)*"?)|([()'])|([^\s()';"]+)/gu

const kindOf = (word: string): Token["kind"] => {
  if (KEYWORDS.has(word)) return "keyword"
  return /^[+-]?\d/u.test(word) ? "plain" : "name"
}

/** One line of Scheme as the stage draws it: keywords, names, strings and comments, with brackets and spaces plain. */
const schemeTokens = (line: string): ReadonlyArray<Token> => {
  const tokens: Array<Token> = []
  for (const { 0: text, 2: comment, 3: string, 5: word } of line.matchAll(TOKEN)) {
    const kind: Token["kind"] =
      comment !== undefined ? "comment" : string !== undefined ? "string" : word !== undefined ? kindOf(word) : "plain"
    const last = tokens.at(-1)
    // Runs of plain text are drawn the same, so they travel as one token and a long line stays under the limit.
    if (last !== undefined && last.kind === "plain" && kind === "plain")
      tokens[tokens.length - 1] = { kind, text: last.text + text }
    else tokens.push({ kind, text })
  }
  return tokens
}

/**
 * A CodeWalk scene from a fenced block's code: one stage line per line of source, numbered from `firstLine`, with
 * signals on the lines `marks` names (counted from 1, as the stage numbers them).
 */
export const codeWalk = (
  label: string,
  code: string,
  options: {
    readonly firstLine?: number
    readonly marks?: Readonly<Record<number, Signal>>
    readonly note?: CodeWalk["note"]
  } = {}
): CodeWalk => {
  const firstLine = options.firstLine ?? 1
  return {
    _tag: "CodeWalk",
    label,
    firstLine,
    lines: code.split("\n").map((line, index): CodeLine => {
      const signal = options.marks?.[firstLine + index]
      return { tokens: schemeTokens(line), ...(signal === undefined ? {} : { signal }) }
    }),
    ...(options.note === undefined ? {} : { note: options.note })
  }
}

/** The code in a Markdown unit's fenced block, without its fences. */
export const fencedCode = (unit: string): string =>
  unit
    .replace(/^\s*(`{3,}|~{3,})[^\n]*\n/u, "")
    .replace(/\n\s*(`{3,}|~{3,})\s*$/u, "")
    .trimEnd()
