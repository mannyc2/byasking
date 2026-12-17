#!/usr/bin/env node
// Pre-fill ../notes/<slug>.jsonl from what the design and the sketches already use.
//
//   node seed-usage.mjs --sandbox <dir> [--ts <dir>]
//
// Reads ../libraries.json, ../seeds.json and ../index/*.jsonl. Copies the TypeScript sources and
// the ```ts blocks of the Markdown sources named in seeds.json into <sandbox>/_scan, type-checks
// them against the installed packages, and maps every identifier that resolves into a library to
// the export row that declares it. Backticked `Module.name` tokens in Markdown prose count too
// when Module names exactly one module. Each hit pre-fills status (use or maybe, from seeds.json),
// where and a source citation. Rows a person has settled (they carry "decided") are left alone;
// everything else is merged, never deleted.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const research = path.dirname(root);
const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(`--${n}`); return i === -1 ? undefined : argv[i + 1]; };
const sandbox = path.resolve(opt("sandbox") || path.join(process.env.HOME || ".", "api-sandbox"));
const tsDir = [opt("ts"), process.env.API_CEREMONY_TS, path.join(here, "node_modules", "typescript")].filter(Boolean).map((p) => path.resolve(p)).find((p) => fs.existsSync(path.join(p, "package.json")));
if (!tsDir) { console.error("typescript not found: pass --ts <dir>"); process.exit(2); }
const ts = createRequire(path.join(tsDir, "package.json"))(tsDir);

const manifest = JSON.parse(fs.readFileSync(path.join(root, "libraries.json"), "utf8"));
const seeds = JSON.parse(fs.readFileSync(path.join(root, "seeds.json"), "utf8"));
const slugOf = (n) => n.replace(/^@/, "").replace("/", "-");
const readJsonl = (p) => fs.existsSync(p) ? fs.readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];

// ---------- index ----------
const libs = manifest.libraries.map((l) => ({ ...l, slug: slugOf(l.name) }));
const byDecl = new Map(); // abs:line -> [row]
const rowById = new Map();
const moduleNames = new Map(); // module -> lib
const libOfId = new Map();
for (const l of libs) {
  const rows = readJsonl(path.join(root, "index", `${l.slug}@${l.version}.jsonl`));
  const mods = readJsonl(path.join(root, "index", `${l.slug}@${l.version}.modules.jsonl`));
  for (const m of mods) if (!m.same_as) moduleNames.set(m.module, l);
  for (const r of rows) {
    rowById.set(r.id, r); libOfId.set(r.id, l);
    if (!r.decl || r.kind === "namespace") continue;
    const [rel, line] = [r.decl.slice(0, r.decl.lastIndexOf(":")), r.decl.slice(r.decl.lastIndexOf(":") + 1)];
    const abs = r.from_dependency ? path.join(sandbox, "node_modules", rel) : path.join(sandbox, "node_modules", r.package, rel);
    const k = `${fs.existsSync(abs) ? fs.realpathSync(abs) : abs}:${line}`;
    if (!byDecl.has(k)) byDecl.set(k, []);
    byDecl.get(k).push(r);
  }
}

// ---------- prelude for Markdown snippets that use names without importing them ----------
// Pool: every module namespace (Effect, Schema, McpServer, Html, ...) exported by an explicit entry of the firm libraries (effect first, so effect's
// namespaces win), plus the namespace aliases the docs use. Names that are also JavaScript globals
// are left out so a snippet's Array or Date keeps its usual meaning.
const JS_GLOBALS = new Set(["Array", "Boolean", "Number", "String", "Function", "Symbol", "BigInt", "Date", "Error", "JSON", "Math", "Object", "Promise", "Proxy", "Reflect", "Record", "Map", "Set", "Request", "Response", "URL", "Headers", "Iterable", "Equal", "Readonly"]);
const ALIASES = { Cloudflare: "@alchemy.run/cloudflare", Alchemy: "alchemy", Drizzle: "@alchemy.run/drizzle", GitHub: "@alchemy.run/github", Domain: "@alchemy.run/domain" };
const pool = new Map();
for (const l of libs.filter((x) => x.tier === "firm")) {
  const mods = readJsonl(path.join(root, "index", `${l.slug}@${l.version}.modules.jsonl`)).filter((m) => m.entry === "explicit" && !m.same_as);
  const rows = readJsonl(path.join(root, "index", `${l.slug}@${l.version}.jsonl`));
  for (const m of mods) for (const r of rows) if (r.module === m.module && r.kind === "namespace" && !JS_GLOBALS.has(r.name) && !pool.has(r.name)) pool.set(r.name, m.module);
}
function prelude(code) {
  const declared = new Set();
  for (const m of code.matchAll(/\b(?:const|let|var|class|function|interface|type|enum|namespace)\s+([A-Za-z_$][\w$]*)/g)) declared.add(m[1]);
  for (const m of code.matchAll(/import\s+(?:type\s+)?(?:\*\s+as\s+(\w+)|\{([^}]*)\}|(\w+))/g)) {
    if (m[1]) declared.add(m[1]); if (m[3]) declared.add(m[3]);
    if (m[2]) for (const n of m[2].split(",")) { const nn = n.trim().split(/\s+as\s+/).pop(); if (nn) declared.add(nn.replace(/^type\s+/, "")); }
  }
  const used = new Set(code.match(/\b[A-Z][\w$]*(?=\.|\b)/g) || []);
  const lines = [];
  const byMod = new Map();
  for (const n of used) {
    if (declared.has(n)) continue;
    if (ALIASES[n]) { lines.push(`import * as ${n} from "${ALIASES[n]}";`); continue; }
    const mod = pool.get(n);
    if (!mod) continue;
    if (!byMod.has(mod)) byMod.set(mod, []);
    byMod.get(mod).push(n);
  }
  for (const [mod, names] of byMod) lines.push(`import { ${names.sort().join(", ")} } from "${mod}";`);
  return lines.length ? lines.join("\n") + "\n" : "";
}

// ---------- copy sources into the sandbox ----------
const scan = path.join(sandbox, "_scan");
if (path.basename(scan) !== "_scan" || !scan.startsWith(sandbox + path.sep)) throw new Error("bad scan dir");
fs.rmSync(scan, { recursive: true, force: true });
fs.mkdirSync(scan, { recursive: true });
const origin = new Map(); // scratch file -> { file (relative to research), lineOffset, seed }
const prose = []; // { token, file, line, seed }
const walk = (d) => fs.statSync(d).isDirectory() ? fs.readdirSync(d).flatMap((n) => n === "node_modules" ? [] : walk(path.join(d, n))) : [d];
seeds.sources.forEach((seed, i) => {
  const src = path.resolve(root, seed.path);
  if (!fs.existsSync(src)) { console.error(`missing seed source ${seed.path}`); return; }
  const isDir = fs.statSync(src).isDirectory();
  for (const f of walk(src)) {
    const relResearch = path.relative(research, f).split(path.sep).join("/");
    const relInSeed = isDir ? path.relative(src, f) : path.basename(f);
    if (/\.(ts|tsx|mts)$/.test(f) && !/\.d\.ts$/.test(f)) {
      const dest = path.join(scan, String(i), relInSeed);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(f, dest);
      origin.set(path.resolve(dest), { file: relResearch, lineOffset: 0, seed });
    } else if (/\.md$/.test(f)) {
      const lines = fs.readFileSync(f, "utf8").split("\n");
      let inCode = false, lang = "", start = 0, buf = [];
      lines.forEach((line, n) => {
        const fence = line.match(/^\s*```(\w*)/);
        if (fence && !inCode) { inCode = true; lang = fence[1]; start = n + 1; buf = []; return; }
        if (fence && inCode) {
          inCode = false;
          if (/^(ts|tsx|typescript|js|javascript)$/.test(lang)) {
            const code = buf.join("\n");
            const pre = prelude(code);
            const dest = path.join(scan, String(i), `${relInSeed.replace(/[^\w.-]/g, "_")}-L${start + 1}.${lang === "tsx" ? "tsx" : "ts"}`);
            fs.mkdirSync(path.dirname(dest), { recursive: true });
            fs.writeFileSync(dest, pre + code + "\nexport {}\n");
            origin.set(path.resolve(dest), { file: relResearch, lineOffset: start - (pre ? pre.split("\n").length - 1 : 0), seed });
          }
          return;
        }
        if (inCode) { buf.push(line); return; }
        for (const m of line.matchAll(/`([A-Z][A-Za-z0-9]*(?:\.[A-Za-z_$][\w$]*)*)[`(<]/g)) prose.push({ token: m[1], file: relResearch, line: n + 1, seed });
      });
    }
  }
});

// ---------- resolve ----------
const hits = new Map(); // id -> { status, where:Set, source:Set }
const RANK = { use: 3, maybe: 2, skip: 1 };
function hit(id, seed, where, cite) {
  if (!hits.has(id)) hits.set(id, { status: seed.status, where: new Set(), source: new Set() });
  const h = hits.get(id);
  if (RANK[seed.status] > RANK[h.status]) h.status = seed.status;
  if (where) h.where.add(where);
  h.source.add(cite);
}
const files = [...origin.keys()];
const program = ts.createProgram(files, {
  noEmit: true, skipLibCheck: true, allowJs: true, checkJs: false, target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, allowImportingTsExtensions: true,
  jsx: ts.JsxEmit.Preserve, types: [], lib: ["lib.esnext.d.ts", "lib.dom.d.ts"],
});
const checker = program.getTypeChecker();
const nm = fs.realpathSync(path.join(sandbox, "node_modules"));
for (const f of files) {
  const sf = program.getSourceFile(f);
  if (!sf) continue;
  const o = origin.get(f);
  const where = o.seed.where || (o.seed.where_by_file && o.seed.where_by_file[path.basename(o.file)]);
  const visit = (node) => {
    if (ts.isIdentifier(node) || ts.isPrivateIdentifier(node)) {
      let s; try { s = checker.getSymbolAtLocation(node); } catch {}
      if (s && s.flags & ts.SymbolFlags.Alias) { try { s = checker.getAliasedSymbol(s); } catch {} }
      const d = s && s.declarations && s.declarations[0];
      if (d && !ts.isSourceFile(d)) {
        const dsf = d.getSourceFile();
        const real = fs.existsSync(dsf.fileName) ? fs.realpathSync(dsf.fileName) : dsf.fileName;
        if (real.startsWith(nm)) {
          const all = byDecl.get(`${real}:${dsf.getLineAndCharacterOfPosition(d.getStart()).line + 1}`) || [];
          const owned = all.filter((r) => !r.from_dependency); // effect's Schema, not alchemy's re-export of it
          const rows = owned.length ? owned : all;
          const line = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1 + o.lineOffset;
          for (const r of rows) if (r.name === s.name || rows.length === 1) hit(r.id, o.seed, where, `${o.file}:${line}`);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}
// prose tokens: `Module.name`
const byBase = new Map();
for (const m of moduleNames.keys()) {
  const b = m.split("/").pop();
  byBase.set(b, byBase.has(b) ? null : m);
}
const uniqueName = new Map(); // export name -> id, when exactly one canonical row has it
for (const r of rowById.values()) uniqueName.set(r.name, uniqueName.has(r.name) ? null : r.id);
for (const p of prose) {
  const [base, name] = p.token.split(".");
  const mod = byBase.get(base);
  const cite = `${p.file}:${p.line}`;
  if (mod && !name) { if (p.seed.status === "use") hit(mod, p.seed, p.seed.where, cite); continue; } // `McpServer`: the module, from the design only
  if (mod && rowById.has(`${mod}#${name}`)) { hit(`${mod}#${name}`, p.seed, p.seed.where, cite); continue; }
  const only = name && uniqueName.get(base);                                   // `Rating.Manual`: a unique export
  if (only) hit(only, p.seed, p.seed.where, cite);
}

// ---------- earlier Effect index: module verdicts and starred exports ----------
const mv = seeds.module_verdicts;
const verdictRows = [];
if (mv && fs.existsSync(path.resolve(root, mv.path))) {
  const seen = new Set();
  for (const o of readJsonl(path.resolve(root, mv.path))) {
    const status = mv.map[o.module_verdict];
    if (status && !seen.has(o.module) && moduleNames.has(o.module)) {
      seen.add(o.module);
      verdictRows.push({ id: o.module, status, source: [`${mv.label}: ${path.relative(research, path.resolve(root, mv.path)).replace(/\.jsonl$/, ".md")}`] });
    }
    const id = `${o.module}#${o.name}`;
    if (o.key_export && rowById.has(id)) hit(id, { status: "use" }, undefined, `${mv.label} (★)`);
  }
}

// ---------- merge into notes ----------
const notesDir = path.join(root, "notes");
fs.mkdirSync(notesDir, { recursive: true });
const MAX_SOURCES = 6;
const perLib = new Map();
const add = (lib, row) => { if (!perLib.has(lib.slug)) perLib.set(lib.slug, []); perLib.get(lib.slug).push(row); };
for (const [id, h] of hits) {
  const lib = libOfId.get(id) || moduleNames.get(id);
  const src = [...h.source].sort();
  const source = src.length > MAX_SOURCES ? [...src.slice(0, MAX_SOURCES), `and ${src.length - MAX_SOURCES} more`] : src;
  add(lib, { id, status: h.status, where: [...h.where].sort(), source });
}
for (const r of verdictRows) add(moduleNames.get(r.id), r);
const summary = [];
for (const l of libs) {
  const file = path.join(notesDir, `${l.slug}.jsonl`);
  const existing = new Map(readJsonl(file).map((r) => [r.id, r]));
  for (const s of perLib.get(l.slug) || []) {
    const e = existing.get(s.id);
    if (!e) { existing.set(s.id, { id: s.id, status: s.status, where: s.where || [], how: "", source: s.source }); continue; }
    if (e.decided) continue;
    if ((RANK[s.status] || 0) > (RANK[e.status] || 0)) e.status = s.status;
    e.where = [...new Set([...(e.where || []), ...(s.where || [])])].sort();
    e.source = [...new Set([...(e.source || []), ...s.source])];
  }
  const out = [...existing.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  fs.writeFileSync(file, out.map((r) => JSON.stringify(r)).join("\n") + (out.length ? "\n" : ""));
  summary.push(`${l.name}: ${out.filter((r) => r.id.includes("#")).length} export notes, ${out.filter((r) => !r.id.includes("#")).length} module notes`);
}
console.log(summary.join("\n"));
