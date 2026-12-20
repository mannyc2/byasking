import { describe, expect, it } from "@effect/vitest"
import type { TokenKind } from "@tutor/design-system/options"
import { Schema } from "effect"
import { type MorphLanguage, tokenize, tokenizeLines } from "../src/index.ts"

const languages: ReadonlyArray<MorphLanguage> = ["typescript", "javascript", "python", "rust", "sql", "go", "plain"]
const joined = (tokens: ReadonlyArray<{ readonly text: string }>) => tokens.map(({ text }) => text).join("")
/** The runs of one kind, in order. */
const runs = (code: string, language: MorphLanguage, kind: TokenKind) =>
  tokenize(code, language).flatMap((token) => (token.kind === kind ? [token.text] : []))

/** What code is made of, and everything a tokenizer can trip on. */
const pieces = [
  '"',
  "'",
  "`",
  "\\",
  "/",
  "*",
  "-",
  "#",
  "$",
  "{",
  "}",
  "(",
  ")",
  "[",
  "]",
  "<",
  ">",
  "=",
  "!",
  "r",
  "@",
  ".",
  " ",
  "\n",
  "\t",
  "//",
  "/*",
  "*/",
  "--",
  "$$",
  "${",
  '"""',
  "'''",
  'r#"',
  "f'",
  "0x1f",
  "1.5e-3",
  "async",
  "type",
  "SELECT",
  "café",
  "𝒳",
  "🙂"
] as const

describe("tokenize", () => {
  it.prop(
    "loses nothing, whatever it's given",
    [Schema.Array(Schema.Literals(pieces)).check(Schema.isMaxLength(60)), Schema.Literals(languages)],
    ([parts, language]) => {
      const code = parts.join("")
      const tokens = tokenize(code, language)
      expect(joined(tokens)).toBe(code)
      expect(tokens.every(({ text }) => text !== "")).toBe(true)
      const lines = code.split("\n")
      expect(tokenizeLines(lines, language).map(joined)).toEqual(lines)
    },
    { arbitrary: { runs: 1500 } }
  )

  it("stays quick on code written to slow a tokenizer down", () => {
    const long = 60_000
    const hostile = ["`${", "/", "(/", "'", '"', "r#", "/*", "a.", "{", "$a", "\\", "f'{", "x ", "type ", "0.", "- "]
    for (const piece of hostile) {
      const code = piece.repeat(Math.floor(long / piece.length))
      for (const language of languages) expect(joined(tokenize(code, language)).length).toBe(code.length)
    }
  }, 10_000)

  it("reads TypeScript", () => {
    const code = "const n: number = 42 // how many"
    expect(tokenize(code, "typescript")).toEqual([
      { kind: "keyword", text: "const" },
      { kind: "plain", text: " " },
      { kind: "name", text: "n" },
      { kind: "plain", text: ": " },
      { kind: "name", text: "number" },
      { kind: "plain", text: " = 42 " },
      { kind: "comment", text: "// how many" }
    ])
    expect(runs("Effect.gen(function* () {", "typescript", "keyword")).toEqual(["function*"])
    expect(runs("const row = yield* db.query(id)", "typescript", "keyword")).toEqual(["const", "yield*"])
  })

  it("reads a template literal as string and code by turns, however deep", () => {
    const code = "`a ${b + `c ${d} e`} f`"
    expect(runs(code, "typescript", "string")).toEqual(["`a ", "`c ", " e`", " f`"])
    expect(runs(code, "typescript", "name")).toEqual(["b", "d"])
    // A brace inside the code part isn't the one that ends it.
    expect(runs("`${{ a: 1 }.a} z`", "typescript", "string")).toEqual(["`", " z`"])
  })

  it("tells a regular expression from a division", () => {
    expect(runs('const ok = /[/"]+/u.test(x)', "javascript", "string")).toEqual(['/[/"]+/u'])
    expect(runs("const mid = (a + b) / 2 / c", "javascript", "string")).toEqual([])
    expect(runs("return /x/.test(y)", "javascript", "string")).toEqual(["/x/"])
  })

  it("keeps a word that's only sometimes a keyword a name when it's one", () => {
    expect(runs("type Id = string", "typescript", "keyword")).toContain("type")
    expect(runs("event.type = kind", "typescript", "keyword")).toEqual([])
    expect(runs("match point:", "python", "keyword")).toEqual(["match"])
    expect(runs("m = match(x)", "python", "keyword")).toEqual([])
  })

  it.each([
    ["python", "x = f'{a}' + '''b'''  # why", ["f'{a}'", "'''b'''"], ["# why"]],
    ["rust", 'let s = r#"a "b" c"#; // "no"', ['r#"a "b" c"#'], ['// "no"']],
    ["sql", "WHERE name = 'O''Brien' -- it's fine", ["'O''Brien'"], ["-- it's fine"]],
    ["go", 's := `raw \\` + "x\\"y" /* done */', ["`raw \\`", '"x\\"y"'], ["/* done */"]],
    ["javascript", "'it\\'s' /* a // b */ + 1", ["'it\\'s'"], ["/* a // b */"]]
  ] as const)("finds the strings and comments in %s", (language, code, strings, comments) => {
    expect(runs(code, language, "string")).toEqual(strings)
    expect(runs(code, language, "comment")).toEqual(comments)
  })

  it("knows a Rust lifetime from a character, and nests its comments", () => {
    expect(runs("fn first<'a>(x: &'a str) -> char { 'b' }", "rust", "string")).toEqual(["'b'"])
    expect(runs("/* a /* b */ c */ let", "rust", "comment")).toEqual(["/* a /* b */ c */"])
    expect(runs("/* a /* b */ c", "go", "comment")).toEqual(["/* a /* b */"])
  })

  it("reads SQL's words however they're written", () => {
    expect(runs("select a from b", "sql", "keyword")).toEqual(["select", "from"])
    expect(runs('SELECT "from" FROM b', "sql", "keyword")).toEqual(["SELECT", "FROM"])
  })

  it("carries a string or a comment over the lines it spans", () => {
    const lines = ["/* one", "two */ let x = 1", "const s = `a", "b`"]
    const kinds = tokenizeLines(lines, "typescript").map((tokens) => tokens.map(({ kind }) => kind))
    expect(kinds[0]).toEqual(["comment"])
    expect(kinds[1]?.[0]).toBe("comment")
    expect(kinds[1]).toContain("keyword")
    expect(kinds[3]).toEqual(["string"])
  })

  it("reads plain text as plain, with nothing picked out", () => {
    expect(tokenize("if this is 'code'", "plain").some(({ kind }) => kind === "keyword")).toBe(false)
  })
})
