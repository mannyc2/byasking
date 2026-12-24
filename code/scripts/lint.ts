/**
 * The repo's architectural lint: what only this repo knows, which Oxlint and the Effect diagnostics can't (those run
 * from `oxlint.config.ts` and tsconfig.base.json). Each family of rules is a file in `scripts/lint`:
 * - boundaries.ts: no-cross-layer-imports (a package imports only those below it in `LAYERS`), no-core-adapters (the
 *   pure core imports no platform, storage or network adapter), no-hand-rolled-surface (MCP tools, HTTP APIs and RPC
 *   groups are built only in packages/capability), no-browser-server-imports and logic-has-no-host (server code stays
 *   out of the browser build, and hosts out of what every surface shares).
 * - words.ts: separator (visible text never joins two values with one) and no-eyebrow (no small or quiet line stands
 *   over a heading: what it says goes under the heading, or in it).
 * - casts.ts: cast-says-why (a cast the compiler can't check has a `// SAFETY:` comment).
 * - manifests.ts: workspace-dependencies (package.json lists the packages here that it imports, and no others).
 * An exception says why on its own line or the one above: `// lint-allow <rule>: <reason>`.
 * Run with `pnpm lint:arch` (part of `pnpm lint`). Uses only the TypeScript compiler, which the repo already has.
 */
import ts from "typescript"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { importedBy, imports, surfaces } from "./lint/boundaries.ts"
import { forcedCasts } from "./lint/casts.ts"
import { type Manifest, manifestFindings } from "./lint/manifests.ts"
import { type Finding, posixPath, type Report, type Rule } from "./lint/rule.ts"
import { eyebrow, separator } from "./lint/words.ts"

const RULES: ReadonlyArray<Rule> = [imports, surfaces, separator, eyebrow, forcedCasts]

const isTest = (file: string) => posixPath(file).includes("/test/") || file.endsWith(".test.ts")

const parse = (file: string, text: string) => ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)

const lintParsed = (file: string, pkg: string, source: ts.SourceFile): ReadonlyArray<Finding> => {
  const findings: Array<Finding> = []
  const lines = source.text.split("\n")
  const report: Report = (rule, node, message) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart())
    if (`${lines[line - 1] ?? ""}${lines[line] ?? ""}`.includes(`lint-allow ${rule}:`)) return
    findings.push({ rule, file, line: line + 1, message })
  }
  const visits = RULES.flatMap((rule) => rule({ file, pkg, isTest: isTest(file) }, report, source) ?? [])
  const walkNode = (node: ts.Node) => {
    for (const visit of visits) visit(node)
    ts.forEachChild(node, walkNode)
  }
  if (visits.length > 0) walkNode(source)
  return findings
}

export const lintSource = (file: string, pkg: string, text: string): ReadonlyArray<Finding> =>
  lintParsed(file, pkg, parse(file, text))

const importsOf = (source: ts.SourceFile): ReadonlyArray<string> => {
  const found: Array<string> = []
  const visit = (node: ts.Node) => {
    const specifier = importedBy(node)
    if (specifier !== undefined) found.push(specifier)
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

const walk = (dir: string, out: Array<string> = []): Array<string> => {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === "dist" || entry.startsWith(".")) continue
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) walk(path, out)
    else if (/\.tsx?$/.test(entry) && !entry.endsWith(".d.ts")) out.push(path)
  }
  return out
}

const lintPackage = (root: string, dir: string): ReadonlyArray<Finding> => {
  const path = join(dir, "package.json")
  if (!existsSync(path)) return []
  const manifest = JSON.parse(readFileSync(path, "utf8")) as Manifest
  const imported = new Set<string>()
  const findings = walk(dir).flatMap((file) => {
    const source = parse(relative(root, file), readFileSync(file, "utf8"))
    for (const specifier of importsOf(source)) imported.add(specifier)
    return lintParsed(relative(root, file), manifest.name, source)
  })
  return [...findings, ...manifestFindings(relative(root, path), manifest, imported)]
}

export const lintRepo = (root: string): ReadonlyArray<Finding> =>
  ["packages", "apps"].flatMap((group) =>
    readdirSync(join(root, group)).flatMap((name) => lintPackage(root, join(root, group, name)))
  )

if (import.meta.url === `file://${process.argv[1]}`) {
  const findings = lintRepo(process.cwd())
  for (const f of findings) console.error(`${f.file}:${f.line}  ${f.rule}  ${f.message}`)
  console.error(findings.length === 0 ? "Lint passed." : `${findings.length} lint findings.`)
  process.exit(findings.length === 0 ? 0 : 1)
}
