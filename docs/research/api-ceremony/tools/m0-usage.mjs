#!/usr/bin/env node
// List every library export the tutor's own code uses, from the code itself (not from docs).
//
//   node m0-usage.mjs --sandbox <dir> --repo <tutor repo> [--out <file>] [--ts <dir>]
//
// Copies the repo's .ts/.tsx files (apps/*, packages/*, scripts/) into <sandbox>/_repo, links the
// workspace packages as @tutor/* so cross-package imports resolve, type-checks them against the
// libraries installed in the sandbox (libraries.json pins), and maps every identifier that resolves
// into a library to the index row that declares it. Writes JSON: one entry per export id with the
// repo package it is used in and every file:line. Nothing in ../notes is changed.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(`--${n}`); return i === -1 ? undefined : argv[i + 1]; };
const sandbox = path.resolve(opt("sandbox") || path.join(process.env.HOME || ".", "api-sandbox"));
const repo = path.resolve(opt("repo") || path.join(root, "..", "..", "tutor"));
const outFile = path.resolve(opt("out") || path.join(root, "usage", "m0.json"));
const tsDir = [opt("ts"), path.join(here, "node_modules", "typescript")].filter(Boolean).map((p) => path.resolve(p)).find((p) => fs.existsSync(path.join(p, "package.json")));
if (!tsDir) { console.error("typescript not found: pass --ts <dir>"); process.exit(2); }
const ts = createRequire(path.join(tsDir, "package.json"))(tsDir);

const manifest = JSON.parse(fs.readFileSync(path.join(root, "libraries.json"), "utf8"));
const slugOf = (n) => n.replace(/^@/, "").replace("/", "-");
const readJsonl = (p) => fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];

const byDecl = new Map();
const libOfId = new Map();
const libByPkg = new Map(manifest.libraries.map((l) => [l.name, l]));
for (const l of manifest.libraries) {
  for (const r of readJsonl(path.join(root, "index", `${slugOf(l.name)}@${l.version}.jsonl`))) {
    libOfId.set(r.id, l.name);
    if (!r.decl || r.kind === "namespace") continue;
    const i = r.decl.lastIndexOf(":");
    const abs = r.from_dependency ? path.join(sandbox, "node_modules", r.decl.slice(0, i)) : path.join(sandbox, "node_modules", r.package, r.decl.slice(0, i));
    const k = `${fs.existsSync(abs) ? fs.realpathSync(abs) : abs}:${r.decl.slice(i + 1)}`;
    if (!byDecl.has(k)) byDecl.set(k, []);
    byDecl.get(k).push(r);
  }
}

// ---------- copy the repo ----------
const dest = path.join(sandbox, "_repo");
if (path.basename(dest) !== "_repo" || !dest.startsWith(sandbox + path.sep)) throw new Error("bad repo dir");
fs.rmSync(dest, { recursive: true, force: true });
const walk = (d) => fs.statSync(d).isDirectory() ? fs.readdirSync(d).flatMap((n) => (n === "node_modules" || n.startsWith(".")) ? [] : walk(path.join(d, n))) : [d];
const files = [];
const pkgDirs = [];
for (const top of ["apps", "packages"]) {
  const t = path.join(repo, top);
  if (!fs.existsSync(t)) continue;
  for (const name of fs.readdirSync(t)) {
    const pj = path.join(t, name, "package.json");
    if (!fs.existsSync(pj)) continue;
    const pkg = JSON.parse(fs.readFileSync(pj, "utf8"));
    pkgDirs.push({ rel: `${top}/${name}`, pkg: pkg.name });
  }
}
for (const f of walk(repo)) {
  const rel = path.relative(repo, f);
  if (!/^(apps|packages|scripts)\//.test(rel)) continue;
  if (!/(\.(ts|tsx|mts)$|package\.json$)/.test(f) || /\.d\.ts$/.test(f)) continue;
  const to = path.join(dest, rel);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(f, to);
  if (!/package\.json$/.test(f)) files.push(to);
}
const linkRoot = path.join(dest, "node_modules");
for (const p of pkgDirs) {
  const link = path.join(linkRoot, p.pkg);
  fs.mkdirSync(path.dirname(link), { recursive: true });
  fs.symlinkSync(path.join(dest, p.rel), link, "dir");
}

// ---------- resolve ----------
const program = ts.createProgram(files, {
  noEmit: true, skipLibCheck: true, target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true, jsx: ts.JsxEmit.Preserve,
  strict: true, types: ["@cloudflare/workers-types"], typeRoots: [path.join(sandbox, "node_modules")],
  lib: ["lib.es2023.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
});
const checker = program.getTypeChecker();
const nm = fs.realpathSync(path.join(sandbox, "node_modules"));
const where = (rel) => {
  const m = rel.match(/^(apps|packages)\/([^/]+)\//);
  if (!m) return "scripts";
  return m[1] === "apps" ? `apps/${m[2]}` : m[2];
};
const uses = new Map();
const unresolvedImports = new Set();
for (const f of files) {
  const sf = program.getSourceFile(f);
  if (!sf) continue;
  const rel = path.relative(dest, f).split(path.sep).join("/");
  const isTest = /(^|\/)test\/|\.test\.tsx?$/.test(rel);
  for (const s of sf.statements) {
    if (ts.isImportDeclaration(s) && ts.isStringLiteral(s.moduleSpecifier)) {
      const spec = s.moduleSpecifier.text;
      if (spec.startsWith(".") || spec.startsWith("@tutor/") || spec.startsWith("node:")) continue;
      const r = ts.resolveModuleName(spec, f, program.getCompilerOptions(), ts.sys);
      if (!r.resolvedModule) unresolvedImports.add(`${spec} (${rel})`);
    }
  }
  const visit = (node) => {
    if (ts.isIdentifier(node)) {
      let s; try { s = checker.getSymbolAtLocation(node); } catch {}
      if (s && s.flags & ts.SymbolFlags.Alias) { try { s = checker.getAliasedSymbol(s); } catch {} }
      const d = s && s.declarations && s.declarations[0];
      if (d && !ts.isSourceFile(d)) {
        const dsf = d.getSourceFile();
        const real = fs.existsSync(dsf.fileName) ? fs.realpathSync(dsf.fileName) : dsf.fileName;
        if (real.startsWith(nm)) {
          const all = byDecl.get(`${real}:${dsf.getLineAndCharacterOfPosition(d.getStart()).line + 1}`) || [];
          const owned = all.filter((r) => !r.from_dependency);
          const rows = owned.length ? owned : all;
          const line = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
          for (const r of rows) {
            if (r.name !== s.name && rows.length !== 1) continue;
            if (!uses.has(r.id)) uses.set(r.id, { id: r.id, library: libOfId.get(r.id), kind: r.kind, where: new Set(), test_only: true, sites: new Set() });
            const u = uses.get(r.id);
            u.where.add(where(rel));
            if (!isTest) u.test_only = false;
            u.sites.add(`tutor/${rel}:${line}`);
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}
const out = [...uses.values()].sort((a, b) => (a.id < b.id ? -1 : 1)).map((u) => ({ ...u, where: [...u.where].sort(), sites: [...u.sites].sort() }));
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify({ repo: path.basename(repo), files: files.length, unresolved_imports: [...unresolvedImports].sort(), uses: out }, null, 1));
const per = {};
for (const u of out) per[u.library] = (per[u.library] || 0) + 1;
console.log(`${files.length} files, ${out.length} exports used`, per, [...unresolvedImports]);
