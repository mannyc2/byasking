/** Which package may import what, and where the surfaces are built. */
import ts from "typescript"
import { posix } from "node:path"
import { posixPath, type Rule } from "./rule.ts"

/** What a capability is made of: the rules, the contracts and the core over them. */
const CORE = ["@tutor/domain", "@tutor/capability", "@tutor/core"]
/** What a screen is drawn with. */
const DRAWING = ["@tutor/domain", "@tutor/design-system", "@tutor/diagram", "@tutor/media", "@tutor/ui"]
/** Everything behind the API's routes. */
const SERVER = [
  ...CORE,
  "@tutor/scheduler",
  "@tutor/learner-store",
  "@tutor/auth",
  "@tutor/course",
  "@tutor/billing",
  "@tutor/agent",
  "@tutor/diagram",
  "@tutor/media"
]
const SCREENS = [...CORE, ...DRAWING, "@tutor/client"]

/** Which workspace packages each package may import. Lower layers never import higher ones. */
export const LAYERS: Record<string, ReadonlyArray<string>> = {
  "@tutor/domain": [],
  "@tutor/design-system": [],
  "@tutor/d1": [],
  "@tutor/diagram": ["@tutor/domain", "@tutor/design-system"],
  "@tutor/media": ["@tutor/domain", "@tutor/design-system", "@tutor/diagram"],
  "@tutor/ui": ["@tutor/domain", "@tutor/design-system", "@tutor/diagram", "@tutor/media"],
  "@tutor/scheduler": ["@tutor/domain"],
  "@tutor/capability": ["@tutor/domain"],
  "@tutor/core": ["@tutor/domain", "@tutor/capability", "@tutor/scheduler", "@tutor/diagram"],
  "@tutor/client": [...CORE, ...DRAWING],
  "@tutor/learner-store": [...CORE, "@tutor/scheduler", "@tutor/diagram"],
  "@tutor/auth": [...CORE, "@tutor/d1"],
  "@tutor/course": [...CORE, "@tutor/d1", "@tutor/diagram"],
  "@tutor/billing": [...CORE, "@tutor/d1"],
  "@tutor/agent": [...CORE, "@tutor/scheduler", "@tutor/diagram", "@tutor/billing", "@tutor/media"],
  // It writes the sign-in and approval pages itself, in the app's own look.
  "@tutor/api": [...SERVER, "@tutor/design-system", "@tutor/ui"],
  "@tutor/web": SCREENS,
  "@tutor/gallery": DRAWING,
  "@tutor/tui": SCREENS,
  "@tutor/ios": SCREENS,
  "@tutor/e2e": [...SERVER, "@tutor/api"],
  "@tutor/infra": ["@tutor/api", "@tutor/web"]
}

/** The pure core: no platform, storage or network adapters. */
const CORE_PACKAGES = new Set(["@tutor/domain", "@tutor/scheduler", "@tutor/capability", "@tutor/core"])
const ADAPTER_IMPORT =
  /^(node:|cloudflare:|alchemy|@alchemy\.run\/|@cloudflare\/|@effect\/platform-|@effect\/sql-|better-auth|@better-auth\/|effect\/sql|effect\/http($|\/)|drizzle-)/

/** The packages that draw in a browser with Effect UI. */
const DRAWS_HTML = new Set(["@tutor/web", "@tutor/gallery", "@tutor/ui", "@tutor/diagram", "@tutor/design-system"])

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

/** What ends up in a browser or on a phone. */
const BROWSER_PACKAGES = new Set([
  "@tutor/design-system",
  "@tutor/diagram",
  "@tutor/media",
  "@tutor/ui",
  "@tutor/client",
  "@tutor/web",
  "@tutor/gallery",
  "@tutor/ios"
])

/** Server-only imports the browser build must never pull in. */
const SERVER_ONLY =
  /^(node:|cloudflare:|alchemy|@alchemy\.run\/|@cloudflare\/|@effect\/platform-(node|bun)|@effect\/sql-|better-auth|@better-auth\/|effect\/sql|drizzle-|@tutor\/(learner-store|auth|billing|api|infra|e2e))/

/** Hosts: a component's `*.logic.ts` and the primitives' options import none, so every host can draw them. */
const HOST_IMPORT =
  /^(effect\/ui\/(html|kit)($|\/)|@effect\/ui-|@tutor\/design-system\/(web|native|tui)($|\/)|@tutor\/diagram\/web($|\/)|@tutor\/media\/web($|\/)|@effect-diagram\/board\/(ui|BoardView)($|\/)|effect-diagram\/(ui|BoardView)($|\/))/

const isShared = (file: string) => file.endsWith(".logic.ts") || posixPath(file).includes("design-system/src/options/")

/**
 * Whether a relative import resolves outside the package its file is in. `file` is relative to the repo root, so the
 * package is its first two segments, such as `packages/core`. Depth alone can't tell: `../../views.ts` may stay inside
 * a deep folder, and `../domain` leaves from a file at the package root.
 */
export const leavesPackage = (file: string, specifier: string): boolean => {
  const path = posixPath(file)
  const root = path.split("/").slice(0, 2).join("/")
  const target = posix.normalize(posix.join(posix.dirname(path), specifier))
  return target !== root && !target.startsWith(`${root}/`)
}

/** What a file may not import, each with why. */
const importProblems = (file: string, pkg: string, specifier: string): ReadonlyArray<readonly [string, string]> => {
  const problems: Array<readonly [rule: string, message: string]> = []
  const target = /^@tutor\/[^/]+/.exec(specifier)?.[0]
  if (target !== undefined && target !== pkg && !(LAYERS[pkg] ?? []).includes(target)) {
    problems.push(["no-cross-layer-imports", `${pkg} may not import ${target}.`])
  }
  if (specifier.startsWith(".") && leavesPackage(file, specifier)) {
    problems.push([
      "no-cross-layer-imports",
      "Import other packages by name, not by a relative path out of this package."
    ])
  }
  if (CORE_PACKAGES.has(pkg) && ADAPTER_IMPORT.test(specifier)) {
    problems.push(["no-core-adapters", `${pkg} is pure: ${specifier} belongs in an adapter package or an app.`])
  }
  // The web app's dev server and the build of the CSS run in Node.
  const browser = BROWSER_PACKAGES.has(pkg) && !file.endsWith("forward.ts") && !file.endsWith("build-css.ts")
  if (browser && SERVER_ONLY.test(specifier)) {
    problems.push(["no-browser-server-imports", `The browser build may not import ${specifier}.`])
  }
  if (isShared(file) && HOST_IMPORT.test(specifier)) {
    problems.push(["logic-has-no-host", `Every host shares this file: ${specifier} belongs in the host's own.`])
  }
  if (!DRAWS_HTML.has(pkg) && pkg !== "@tutor/infra" && /^effect\/ui\/html($|\/)/.test(specifier)) {
    problems.push(["no-browser-server-imports", "Server code may not import the browser host."])
  }
  return problems
}

/** What a node imports: the module of an `import`, an `export from` or an `import()`. */
export const importedBy = (node: ts.Node): string | undefined => {
  if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
    return node.moduleSpecifier !== undefined && ts.isStringLiteral(node.moduleSpecifier)
      ? node.moduleSpecifier.text
      : undefined
  }
  if (!ts.isCallExpression(node) || node.expression.kind !== ts.SyntaxKind.ImportKeyword) return undefined
  const [module] = node.arguments
  return module !== undefined && ts.isStringLiteral(module) ? module.text : undefined
}

export const imports: Rule = ({ file, isTest, pkg }, report) => {
  if (isTest) return undefined
  return (node) => {
    const specifier = importedBy(node)
    if (specifier === undefined) return
    for (const [rule, message] of importProblems(file, pkg, specifier)) report(rule, node, message)
  }
}

export const surfaces: Rule = ({ isTest, pkg }, report) => {
  if (isTest || pkg === "@tutor/capability") return undefined
  return (node) => {
    if (!ts.isPropertyAccessExpression(node) || !ts.isIdentifier(node.expression)) return
    const name = `${node.expression.text}.${node.name.text}`
    if (SURFACE_BUILDERS.has(name) || SURFACE_NAMESPACES.has(node.expression.text)) {
      report("no-hand-rolled-surface", node, `${name}: surfaces are built only in packages/capability.`)
    }
  }
}
