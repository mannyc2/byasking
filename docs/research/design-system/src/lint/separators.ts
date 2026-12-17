/**
 * Bans values joined by a separator, like "15/21 · 500 · ui" or
 * "Plato’s Meno / Meno’s paradox". Shown text says what it means in words
 * ("15 px on a 21 px line, weight 500"), or puts each value where it
 * belongs. The owner's rule, 2026-12-15.
 *
 * Two passes:
 *   1. source: every string literal and template literal in src/**\/*.ts,
 *      skipping comments, types and import paths;
 *   2. output: the text of the rendered reference page, outside <pre>,
 *      <code>, <script> and <style>, so a separator built from parts (a
 *      span holding "/" between two others) is caught too.
 *
 * Run with `npm run lint`. Exits 1 on any hit.
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import ts from "typescript"

/** A separator character between two values, with space on either side. */
const SEPARATOR = /\S\s+(?:[·•∙⋅|/–—]|\\u00b7)\s+\S/u

/** Literal text that is code, not UI: snippets shown in <pre> on the reference page, and CSS. */
const isCodeSnippet = (text: string): boolean =>
  /^[\w.]+\(h[,)]|=>|^\[|\bh\./.test(text) || (text.includes("{") && text.includes("}") && text.includes(";"))

const root = new URL("../..", import.meta.url).pathname
const files = (dir: string): Array<string> =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : path.endsWith(".ts") ? [path] : []
  })

interface Hit {
  readonly where: string
  readonly text: string
}

const sourceHits = (): Array<Hit> => {
  const hits: Array<Hit> = []
  for (const path of files(join(root, "src"))) {
    if (path.endsWith("lint/separators.ts")) continue
    const source = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true)
    const check = (node: ts.Node, text: string) => {
      if (SEPARATOR.test(text) && !isCodeSnippet(text)) {
        const { line } = source.getLineAndCharacterOfPosition(node.getStart())
        hits.push({ where: `${relative(root, path)}:${line + 1}`, text })
      }
    }
    const visit = (node: ts.Node): void => {
      if (ts.isTypeNode(node) || ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) check(node, node.text)
      else if (ts.isTemplateExpression(node)) {
        // Join the template's literal parts with a stand-in value, so `${a} · ${b}` reads "x · x".
        check(node, [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join("x"))
      }
      ts.forEachChild(node, visit)
    }
    visit(source)
  }
  return hits
}

const decode = (s: string) =>
  s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))

const outputHits = (): Array<Hit> => {
  const page = join(root, "dist/reference/index.html")
  let html: string
  try {
    html = readFileSync(page, "utf8")
  } catch {
    return [{ where: "dist/reference/index.html", text: "missing: run npm run reference first" }]
  }
  const body = html
    .replace(/<(script|style|pre|code)\b[\s\S]*?<\/\1>/gi, " ")
    // Block-level ends become line breaks, inline tags vanish, so text split
    // across spans is read as the browser shows it.
    .replace(/<\/(p|div|li|h[1-6]|section|header|footer|button|label|summary|td|th|tr|ol|ul|form|nav|main|aside)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
  const lines = decode(body).split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l !== "")
  return lines.filter((l) => SEPARATOR.test(l)).map((text) => ({ where: "rendered reference page", text }))
}

const hits = [...sourceHits(), ...outputHits()]
for (const hit of hits) console.log(`${hit.where}: values joined by a separator: ${JSON.stringify(hit.text.slice(0, 120))}`)
if (hits.length > 0) {
  console.log(`\n${hits.length} hit(s). Say it in words, or give each value its own place.`)
  process.exit(1)
}
console.log("separators: no values joined by a separator")
