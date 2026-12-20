/** What each language reserves and how it comments. How its strings end is in `scan.ts`. */
import type { MorphLanguage } from "./schema.ts"

export interface Grammar {
  readonly keywords: ReadonlySet<string>
  /** Keywords in one place and names in another, such as TypeScript's `type`. */
  readonly contextual: ReadonlySet<string>
  /** SQL's keywords are the same in either case. */
  readonly ignoresCase: boolean
  readonly lineComment: string | undefined
  /** The C-style comment, and whether one can hold another. */
  readonly blockComment: "flat" | "nested" | undefined
}

const words = (text: string): ReadonlySet<string> => new Set(text.split(/\s+/).filter(Boolean))
const none: ReadonlySet<string> = new Set()

const javascript = `async await break case catch class const continue debugger default delete do else export extends
  false finally for function if import in instanceof let new null return static super switch this throw true try
  typeof undefined var void while with yield`

const grammar = (keywords: string, rest: Partial<Grammar>): Grammar => ({
  keywords: words(keywords),
  contextual: none,
  ignoresCase: false,
  lineComment: undefined,
  blockComment: undefined,
  ...rest
})

export const grammars: Readonly<Record<MorphLanguage, Grammar>> = {
  javascript: grammar(javascript, {
    contextual: words("as from get of set"),
    lineComment: "//",
    blockComment: "flat"
  }),
  typescript: grammar(`${javascript} enum implements interface private protected public readonly`, {
    contextual: words(
      "abstract as asserts declare from get global infer is keyof module namespace of satisfies set type"
    ),
    lineComment: "//",
    blockComment: "flat"
  }),
  python: grammar(
    `False None True and as assert async await break class continue def del elif else except finally for from global if
     import in is lambda nonlocal not or pass raise return try while with yield`,
    { contextual: words("case match type"), lineComment: "#" }
  ),
  rust: grammar(
    `as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut
     pub ref return self Self static struct super trait true type unsafe use where while`,
    { lineComment: "//", blockComment: "nested" }
  ),
  go: grammar(
    `break case chan const continue default defer else fallthrough false for func go goto if import interface iota map
     nil package range return select struct switch true type var`,
    { lineComment: "//", blockComment: "flat" }
  ),
  sql: grammar(
    `ADD ALL ALTER ANALYZE AND ANY AS ASC BEGIN BETWEEN BY CASCADE CASE CHECK COMMIT CONSTRAINT CREATE CROSS CURRENT
     DEFAULT DELETE DESC DISTINCT DROP ELSE END EXCEPT EXISTS EXPLAIN FALSE FETCH FILTER FIRST FOLLOWING FOREIGN FROM
     FULL GROUP HAVING ILIKE IN INDEX INNER INSERT INTERSECT INTERVAL INTO IS JOIN KEY LAST LATERAL LEFT LIKE LIMIT
     MATERIALIZED NATURAL NOT NULL NULLS OFFSET ON OR ORDER OUTER OVER PARTITION PRECEDING PRIMARY RECURSIVE REFERENCES
     RETURNING RIGHT ROLLBACK ROW ROWS SELECT SET TABLE THEN TRUE UNBOUNDED UNION UNIQUE UPDATE USING VALUES VIEW WHEN
     WHERE WINDOW WITH`,
    { ignoresCase: true, lineComment: "--", blockComment: "nested" }
  ),
  plain: grammar("", {})
}
