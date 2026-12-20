/**
 * The repo's architectural lint: the boundaries only this repo knows, which Oxlint and the Effect
 * diagnostics can't (those run from `oxlint.config.ts` and tsconfig.base.json). Five layering rules,
 * ported in spirit from Ratstack, and the design system's separator check (decision 14):
 * - no-cross-layer-imports: a package imports only the packages below it in `LAYERS`.
 * - no-core-adapters: the pure core imports no platform, storage or network adapter.
 * - no-hand-rolled-surface: MCP tools, HTTP APIs and RPC groups are built only in packages/capability.
 * - no-browser-server-imports, logic-has-no-host: server code stays out of the browser build, and hosts
 *   out of what every surface shares: a component's logic and the primitives' options.
 * - separator: visible text never joins two values with a separator.
 * Run with `pnpm lint:arch` (part of `pnpm lint`). Uses only the TypeScript compiler, which the repo already has.
 */
import ts from "typescript"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { join, posix, relative, sep } from "node:path"

export interface Finding {
  readonly rule: string
  readonly file: string
  readonly line: number
  readonly message: string
}

/** Which workspace packages each package may import. Lower layers never import higher ones. */
export const LAYERS: Record<string, ReadonlyArray<string>> = {
  "@tutor/domain": [],
  "@tutor/design-system": [],
  "@tutor/diagram": ["@tutor/domain", "@tutor/design-system"],
  "@tutor/media": ["@tutor/domain", "@tutor/design-system", "@tutor/diagram"],
  "@tutor/ui": ["@tutor/domain", "@tutor/design-system", "@tutor/diagram", "@tutor/media"],
  "@tutor/scheduler": ["@tutor/domain"],
  "@tutor/capability": ["@tutor/domain"],
  "@tutor/core": ["@tutor/domain", "@tutor/capability", "@tutor/scheduler", "@tutor/diagram"],
  "@tutor/learner-store": ["@tutor/domain", "@tutor/capability", "@tutor/core", "@tutor/scheduler", "@tutor/diagram"],
  "@tutor/auth": ["@tutor/domain", "@tutor/capability", "@tutor/core"],
  "@tutor/course": ["@tutor/domain", "@tutor/capability", "@tutor/core", "@tutor/diagram"],
  "@tutor/billing": ["@tutor/domain", "@tutor/capability", "@tutor/core"],
  "@tutor/agent": [
    "@tutor/domain",
    "@tutor/capability",
    "@tutor/core",
    "@tutor/scheduler",
    "@tutor/diagram",
    "@tutor/billing",
    "@tutor/media"
  ],
  "@tutor/api": [
    "@tutor/domain",
    "@tutor/capability",
    "@tutor/core",
    "@tutor/scheduler",
    "@tutor/learner-store",
    "@tutor/auth",
    "@tutor/course",
    "@tutor/billing",
    "@tutor/agent",
    "@tutor/diagram",
    "@tutor/media",
    "@tutor/ui"
  ],
  "@tutor/web": [
    "@tutor/domain",
    "@tutor/capability",
    "@tutor/core",
    "@tutor/design-system",
    "@tutor/diagram",
    "@tutor/media",
    "@tutor/ui"
  ],
  "@tutor/gallery": ["@tutor/domain", "@tutor/design-system", "@tutor/diagram", "@tutor/media", "@tutor/ui"],
  "@tutor/tui": [
    "@tutor/domain",
    "@tutor/capability",
    "@tutor/core",
    "@tutor/design-system",
    "@tutor/diagram",
    "@tutor/media",
    "@tutor/ui"
  ],
  "@tutor/ios": [
    "@tutor/domain",
    "@tutor/capability",
    "@tutor/core",
    "@tutor/design-system",
    "@tutor/diagram",
    "@tutor/media",
    "@tutor/ui"
  ],
  "@tutor/e2e": [
    "@tutor/domain",
    "@tutor/capability",
    "@tutor/scheduler",
    "@tutor/core",
    "@tutor/learner-store",
    "@tutor/auth",
    "@tutor/course",
    "@tutor/billing",
    "@tutor/agent",
    "@tutor/diagram",
    "@tutor/media",
    "@tutor/api"
  ],
  "@tutor/infra": ["@tutor/api", "@tutor/web"]
}

/** The pure core: no platform, storage or network adapters. */
const CORE_PACKAGES = new Set(["@tutor/domain", "@tutor/scheduler", "@tutor/capability", "@tutor/core"])
const ADAPTER_IMPORT =
  /^(node:|cloudflare:|alchemy|@alchemy\.run\/|@cloudflare\/|@effect\/platform-|@effect\/sql-|better-auth|@better-auth\/|effect\/sql|effect\/http($|\/)|drizzle-)/

/** Surface builders: only packages/capability may call them. */
const SURFACE_BUILDERS = new Set([
  "Tool.make",
  "Toolkit.make",
  "HttpApi.make",
  "HttpApiGroup.make",
  "Rpc.make",
  "RpcGroup.make"
])
const SURFACE_NAMESPACES = new Set(["HttpApiEndpoint", "HttpApiBuilder"])

/** Server-only imports the browser build must never pull in. */
const SERVER_ONLY =
  /^(node:|cloudflare:|alchemy|@alchemy\.run\/|@cloudflare\/|@effect\/platform-(node|bun)|@effect\/sql-|better-auth|@better-auth\/|effect\/sql|drizzle-|@tutor\/(learner-store|auth|billing|api|infra|e2e))/

/** Hosts: a component's `*.logic.ts` and the primitives' options import none, so every host can draw them. */
const HOST_IMPORT =
  /^(effect\/ui\/(html|kit)($|\/)|@effect\/ui-|@tutor\/design-system\/(web|native|tui)($|\/)|@tutor\/diagram\/web($|\/)|@tutor\/media\/web($|\/)|@effect-diagram\/board\/(ui|BoardView)($|\/)|effect-diagram\/(ui|BoardView)($|\/))/

const isShared = (file: string) =>
  file.endsWith(".logic.ts") || file.includes(`design-system${sep}src${sep}options${sep}`)

/** A separator between two values in visible text: a middle dot, bullet, pipe, slash or dash with spaces round it. */
const SEPARATOR = /\S\s+(·|•|\||\/|—|–|-)\s+\S/

const isVisibleTextFile = (file: string) =>
  (file.includes(`apps${sep}web${sep}src${sep}`) && !file.endsWith("forward.ts")) ||
  file.includes(`apps${sep}gallery${sep}src${sep}`) ||
  file.includes(`apps${sep}tui${sep}src${sep}`) ||
  file.includes(`apps${sep}ios${sep}src${sep}`) ||
  file.includes(`packages${sep}ui${sep}src${sep}`) ||
  file.endsWith(`apps${sep}api${sep}src${sep}pages.ts`)

const isTest = (file: string) => file.includes(`${sep}test${sep}`) || file.endsWith(".test.ts")

/** An element's `.key(...)`: it tells siblings apart and is never shown. */
const isElementKey = (node: ts.Node) =>
  ts.isCallExpression(node.parent) &&
  ts.isPropertyAccessExpression(node.parent.expression) &&
  node.parent.expression.name.text === "key"

/** A path such as `/captures/${a}/${b}.png`. */
const isPath = (node: ts.TemplateExpression) => /^\/\S+$/.test(node.head.text)

/**
 * Whether a relative import resolves outside the package its file is in. `file` is relative to the repo root, so the
 * package is its first two segments, such as `packages/core`. Depth alone can't tell: `../../views.ts` may stay inside
 * a deep folder, and `../domain` leaves from a file at the package root.
 */
export const leavesPackage = (file: string, specifier: string): boolean => {
  const path = file.split(sep).join("/")
  const root = path.split("/").slice(0, 2).join("/")
  const target = posix.normalize(posix.join(posix.dirname(path), specifier))
  return target !== root && !target.startsWith(`${root}/`)
}

export const lintSource = (file: string, pkg: string, text: string): ReadonlyArray<Finding> => {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true)
  const findings: Array<Finding> = []
  const lines = text.split("\n")
  const report = (rule: string, node: ts.Node, message: string) => {
    const line = source.getLineAndCharacterOfPosition(node.getStart()).line
    // An explicit, explained exception on the line above or the same line.
    if (`${lines[line - 1] ?? ""}${lines[line] ?? ""}`.includes(`lint-allow ${rule}:`)) return
    findings.push({ rule, file, line: line + 1, message })
  }
  const test = isTest(file)
  const visible = !test && isVisibleTextFile(file)

  const checkImport = (node: ts.Node, specifier: string) => {
    if (test) return
    const target = /^@tutor\/[^/]+/.exec(specifier)?.[0]
    if (target && target !== pkg && !(LAYERS[pkg] ?? []).includes(target)) {
      report("no-cross-layer-imports", node, `${pkg} may not import ${target}.`)
    }
    if (specifier.startsWith(".") && leavesPackage(file, specifier)) {
      report(
        "no-cross-layer-imports",
        node,
        "Import other packages by name, not by a relative path out of this package."
      )
    }
    if (CORE_PACKAGES.has(pkg) && ADAPTER_IMPORT.test(specifier)) {
      report("no-core-adapters", node, `${pkg} is pure: ${specifier} belongs in an adapter package or an app.`)
    }
    const browser =
      (pkg === "@tutor/web" && !file.endsWith("forward.ts")) ||
      pkg === "@tutor/gallery" ||
      pkg === "@tutor/ios" ||
      pkg === "@tutor/ui" ||
      pkg === "@tutor/diagram" ||
      pkg === "@tutor/media" ||
      (pkg === "@tutor/design-system" && !file.endsWith("build-css.ts"))
    if (browser && SERVER_ONLY.test(specifier)) {
      report("no-browser-server-imports", node, `The browser build may not import ${specifier}.`)
    }
    if (isShared(file) && HOST_IMPORT.test(specifier)) {
      report("logic-has-no-host", node, `Every host shares this file: ${specifier} belongs in the host's own.`)
    }
    if (
      pkg !== "@tutor/web" &&
      pkg !== "@tutor/gallery" &&
      pkg !== "@tutor/ui" &&
      pkg !== "@tutor/diagram" &&
      pkg !== "@tutor/design-system" &&
      /^effect\/ui\/html($|\/)/.test(specifier) &&
      !file.includes(`${sep}infra${sep}`)
    ) {
      report("no-browser-server-imports", node, "Server code may not import the browser host.")
    }
  }

  const visit = (node: ts.Node) => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      checkImport(node, node.moduleSpecifier.text)
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const arg = node.arguments[0]
      if (arg && ts.isStringLiteral(arg)) checkImport(node, arg.text)
    }
    if (
      !test &&
      pkg !== "@tutor/capability" &&
      ts.isPropertyAccessExpression(node) &&
      ts.isIdentifier(node.expression)
    ) {
      const name = `${node.expression.text}.${node.name.text}`
      if (SURFACE_BUILDERS.has(name) || SURFACE_NAMESPACES.has(node.expression.text)) {
        report("no-hand-rolled-surface", node, `${name}: surfaces are built only in packages/capability.`)
      }
    }
    if (visible && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
      const parent = node.parent
      const isModulePath = ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent)
      // A bare separator, as in `.join(" · ")`, joins values just the same.
      if (!isModulePath && (SEPARATOR.test(node.text) || /^\s+(·|•|\||\/|—|–|-)\s+$/.test(node.text))) {
        report(
          "separator",
          node,
          `Visible text joins values with a separator: "${node.text}". Put each value on its own line.`
        )
      }
    }
    if (visible && ts.isTemplateExpression(node) && !isElementKey(node) && !isPath(node)) {
      // `${a} · ${b}`: a span that is only a separator between two values.
      for (const span of node.templateSpans) {
        if (/^\s*(·|•|\||\/|—|–|-)\s*$/.test(span.literal.text) && span !== node.templateSpans.at(-1)) {
          report("separator", node, "Visible text joins two values with a separator. Put each value on its own line.")
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return findings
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

export const lintRepo = (root: string): ReadonlyArray<Finding> => {
  const findings: Array<Finding> = []
  for (const group of ["packages", "apps"]) {
    for (const name of readdirSync(join(root, group))) {
      const dir = join(root, group, name)
      const manifest = join(dir, "package.json")
      if (!existsSync(manifest)) continue
      const pkg = (JSON.parse(readFileSync(manifest, "utf8")) as { name: string }).name
      for (const file of walk(dir)) {
        findings.push(...lintSource(relative(root, file), pkg, readFileSync(file, "utf8")))
      }
    }
  }
  return findings
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const findings = lintRepo(process.cwd())
  for (const f of findings) console.error(`${f.file}:${f.line}  ${f.rule}  ${f.message}`)
  console.error(findings.length === 0 ? "Lint passed." : `${findings.length} lint findings.`)
  process.exit(findings.length === 0 ? 0 : 1)
}
