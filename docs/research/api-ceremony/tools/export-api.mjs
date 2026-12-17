#!/usr/bin/env node
// Export every public API of one npm package into JSONL.
//
//   node export-api.mjs <package>[@<version>] --sandbox <dir> --out <dir> [--install]
//
// --install   npm-installs <package>@<version> (exact, --ignore-scripts) into the sandbox first.
// --sandbox   a directory with a package.json and node_modules; the package is read from there.
// --out       where index/<slug>@<version>.jsonl, .modules.jsonl and .meta.json are written.
// --ts        path to a typescript package directory (default: ./node_modules/typescript next to
//             this script, or $API_CEREMONY_TS).
//
// What counts as public: every subpath in package.json "exports" (wildcards expanded against the
// files on disk, honouring null exclusions the way Node resolves them), or "types"/"main" when
// there is no exports map. Each entry's exports are read with the TypeScript checker from the
// shipped .d.ts (or .ts) files. A declaration reachable from several entries is listed once, under
// its canonical module (explicit entries before wildcard ones, then the shortest path), and the
// other import paths go in also_from. `export * as X from "./file"` becomes one namespace row; if
// that file is not itself an entry, its members are listed under the pseudo-module "<module>/X".
// Ambient files (no import/export, e.g. @cloudflare/workers-types) list their globals under
// "<package> (global)" and each `declare module "x"` block under "x".

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));

// ---------- args ----------
const argv = process.argv.slice(2);
const opts = { install: false };
const positional = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === "--install") opts.install = true;
  else if (a.startsWith("--")) opts[a.slice(2)] = argv[++i];
  else positional.push(a);
}
if (positional.length !== 1 || !opts.sandbox || !opts.out) {
  console.error("usage: node export-api.mjs <package>[@<version>] --sandbox <dir> --out <dir> [--install] [--ts <dir>]");
  process.exit(2);
}
const spec = positional[0];
const at = spec.lastIndexOf("@");
const pkgName = at > 0 ? spec.slice(0, at) : spec;
const wantVersion = at > 0 ? spec.slice(at + 1) : undefined;
const sandbox = path.resolve(opts.sandbox);
const outDir = path.resolve(opts.out);

// ---------- typescript ----------
function loadTs() {
  const candidates = [opts.ts, process.env.API_CEREMONY_TS, path.join(scriptDir, "node_modules", "typescript")].filter(Boolean);
  for (const c of candidates) {
    const abs = path.resolve(c);
    try { return createRequire(path.join(abs, "package.json"))(abs); } catch {}
  }
  console.error("typescript not found: run `npm install` in tools/, or pass --ts <dir>");
  process.exit(2);
}
const ts = loadTs();

// ---------- install ----------
if (opts.install) {
  if (!wantVersion) { console.error("--install needs an exact version"); process.exit(2); }
  fs.mkdirSync(sandbox, { recursive: true });
  const pj = path.join(sandbox, "package.json");
  if (!fs.existsSync(pj)) fs.writeFileSync(pj, JSON.stringify({ name: "api-ceremony-sandbox", private: true }, null, 2));
  execFileSync("npm", ["install", `${pkgName}@${wantVersion}`, "--save-exact", "--ignore-scripts", "--legacy-peer-deps", "--no-audit", "--no-fund"],
    { cwd: sandbox, stdio: "inherit" });
}

const pkgDir = path.join(sandbox, "node_modules", pkgName);
const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgDir, "package.json"), "utf8"));
if (wantVersion && pkgJson.version !== wantVersion) {
  console.error(`${pkgName}: sandbox has ${pkgJson.version}, asked for ${wantVersion} (use --install)`);
  process.exit(1);
}
const version = pkgJson.version;

// ---------- entry points ----------
const COND_ORDER = ["types", "import", "default", "node", "worker", "workerd", "require", "browser", "bun"];
// returns null (excluded), undefined (nothing usable) or { types?: string, js?: string }
function pickTarget(v) {
  if (v === null) return null;
  if (typeof v === "string") return /\.d\.[mc]?ts$/.test(v) ? { types: v } : { js: v };
  if (Array.isArray(v)) { for (const x of v) { const r = pickTarget(x); if (r !== undefined) return r; } return undefined; }
  if (typeof v === "object") {
    if (typeof v.types === "string") return { types: v.types };
    for (const k of COND_ORDER) if (k in v) { const r = pickTarget(v[k]); if (r !== undefined) return r; }
  }
  return undefined;
}
function typesPathOf(t) {
  if (!t) return undefined;
  if (t.types) return t.types;
  const js = t.js;
  if (/\.d\.[mc]?ts$/.test(js) || /\.tsx?$/.test(js)) return js;
  const m = js.match(/^(.*)\.([mc]?)js$/);
  if (m) return `${m[1]}.d.${m[2]}ts`;
  return `${js}.d.ts`;
}
const exportsMap = typeof pkgJson.exports === "string" || Array.isArray(pkgJson.exports) ? { ".": pkgJson.exports }
  : pkgJson.exports && typeof pkgJson.exports === "object" && !Object.keys(pkgJson.exports).some((k) => k.startsWith(".")) ? { ".": pkgJson.exports }
  : pkgJson.exports;

function patternCompare(a, b) { // Node's PATTERN_KEY_COMPARE: longer prefix first, then longer key
  const ai = a.indexOf("*"), bi = b.indexOf("*");
  const ab = ai === -1 ? a.length : ai + 1, bb = bi === -1 ? b.length : bi + 1;
  if (ab !== bb) return bb - ab;
  return b.length - a.length;
}
function resolveSubpath(subpath) { // -> types path (relative) or null
  if (subpath in exportsMap) return exportsMap[subpath] === null ? null : typesPathOf(pickTarget(exportsMap[subpath]));
  const keys = Object.keys(exportsMap).filter((k) => {
    const i = k.indexOf("*"); if (i === -1 || k.indexOf("*", i + 1) !== -1) return false;
    const pre = k.slice(0, i), suf = k.slice(i + 1);
    return subpath.length >= k.length && subpath.startsWith(pre) && subpath.endsWith(suf);
  }).sort(patternCompare);
  if (!keys.length) return undefined;
  const k = keys[0];
  const star = subpath.slice(k.indexOf("*"), subpath.length - (k.length - k.indexOf("*") - 1));
  const t = pickTarget(exportsMap[k]);
  if (t === null) return null;
  const tp = typesPathOf(t);
  return tp && tp.split("*").join(star);
}
function walk(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p)); else out.push(p);
  }
  return out;
}
const norm = (p) => path.posix.normalize(p.replace(/^\.\//, ""));
const existing = (rel) => {
  if (!rel) return undefined;
  const abs = path.join(pkgDir, rel);
  if (fs.existsSync(abs)) return abs;
  for (const alt of [rel.replace(/\.d\.ts$/, ".ts"), rel.replace(/\.d\.mts$/, ".mts")]) if (alt !== rel && fs.existsSync(path.join(pkgDir, alt))) return path.join(pkgDir, alt);
  return undefined;
};

const entries = []; // { module, subpath, file, explicit }
const skipped = [];
if (exportsMap) {
  for (const [key, val] of Object.entries(exportsMap)) {
    if (!key.startsWith(".") || /\.(json|css|wasm|node)$/.test(key) || key === "./package.json") continue;
    const t = pickTarget(val);
    if (t === null) continue;
    const tp = typesPathOf(t);
    if (!tp) { skipped.push({ subpath: key, reason: "no types target" }); continue; }
    if (!key.includes("*")) {
      const f = existing(tp);
      if (f) entries.push({ subpath: key, file: f, explicit: true });
      else skipped.push({ subpath: key, reason: `missing ${tp}` });
      continue;
    }
    const [pre, suf] = norm(tp).split("*");
    const base = path.join(pkgDir, pre.slice(0, pre.lastIndexOf("/") + 1));
    for (const abs of walk(base)) {
      const rel = path.relative(pkgDir, abs).split(path.sep).join("/");
      if (!rel.startsWith(pre) || !rel.endsWith(suf) || rel.length < pre.length + suf.length) continue;
      if (/\.d\.[mc]?ts\.map$/.test(rel) || /\.(test|spec)\.[mc]?tsx?$/.test(rel)) continue;
      if (suf === ".ts" && /\.d\.ts$/.test(rel)) continue;
      const star = rel.slice(pre.length, rel.length - suf.length);
      const subpath = key.split("*").join(star);
      const back = resolveSubpath(subpath);
      if (!back || norm(back) !== rel) continue; // excluded by a null entry or shadowed by a more specific key
      entries.push({ subpath, file: abs, explicit: false });
    }
  }
} else {
  const tp = pkgJson.types || pkgJson.typings || typesPathOf(pickTarget(pkgJson.module || pkgJson.main || "index.js"));
  const f = existing(tp);
  if (f) entries.push({ subpath: ".", file: f, explicit: true });
  else skipped.push({ subpath: ".", reason: `missing ${tp}` });
}
// dedupe subpaths that map to one file (keep the explicit / shortest)
const bySub = new Map();
for (const e of entries) if (!bySub.has(e.subpath)) bySub.set(e.subpath, e);
const segs = (s) => (s === "." ? 0 : s.split("/").length);
const ordered = [...bySub.values()].sort((a, b) => (b.explicit - a.explicit) || segs(a.subpath) - segs(b.subpath) || a.subpath.localeCompare(b.subpath));
for (const e of ordered) e.module = e.subpath === "." ? pkgName : pkgName + e.subpath.slice(1);
const fileToModule = new Map();
for (const e of ordered) if (!fileToModule.has(path.resolve(e.file))) fileToModule.set(path.resolve(e.file), e.module);

// ---------- program ----------
const program = ts.createProgram(ordered.map((e) => e.file), {
  noEmit: true, skipLibCheck: true, allowJs: false, target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler,
  allowImportingTsExtensions: true, allowArbitraryExtensions: true, resolveJsonModule: true,
  jsx: ts.JsxEmit.Preserve, types: [], lib: ["lib.esnext.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
});
const checker = program.getTypeChecker();

// ---------- helpers ----------
const relFromPkg = (f) => {
  const r = path.relative(pkgDir, f).split(path.sep).join("/");
  if (!r.startsWith("..")) return r;
  return path.relative(path.join(sandbox, "node_modules"), f).split(path.sep).join("/");
};
const depOf = (f) => {
  const r = path.relative(pkgDir, f);
  if (!r.startsWith("..")) return undefined;
  const m = path.relative(path.join(sandbox, "node_modules"), f).split(path.sep);
  return m[0].startsWith("@") ? `${m[0]}/${m[1]}` : m[0];
};
const collapse = (s) => s.replace(/[ \t]*\n[ \t]*/g, " ").replace(/\s{2,}/g, " ").trim();
function firstParagraph(s, cap = 400) {
  if (!s) return "";
  const p = collapse(s.split(/\n\s*\n/)[0]);
  return p.length > cap ? p.slice(0, cap - 1) + "…" : p;
}
const KIND = {
  [ts.SyntaxKind.FunctionDeclaration]: "function", [ts.SyntaxKind.ClassDeclaration]: "class",
  [ts.SyntaxKind.InterfaceDeclaration]: "interface", [ts.SyntaxKind.TypeAliasDeclaration]: "type",
  [ts.SyntaxKind.EnumDeclaration]: "enum", [ts.SyntaxKind.ModuleDeclaration]: "namespace",
};
function kindOf(d) {
  if (KIND[d.kind]) return KIND[d.kind];
  if (ts.isVariableDeclaration(d)) {
    const fl = d.parent && d.parent.flags;
    return fl & ts.NodeFlags.Const ? "const" : fl & ts.NodeFlags.Let ? "let" : "var";
  }
  if (ts.isSourceFile(d)) return "module";
  return ts.SyntaxKind[d.kind];
}
function memberNames(d) {
  const ms = d.members || (d.body && d.body.statements) || [];
  const names = [];
  for (const m of ms) {
    if (m.name && m.name.getText) names.push(m.name.getText());
    else if (ts.isVariableStatement(m)) for (const v of m.declarationList.declarations) names.push(v.name.getText());
    else if (m.kind === ts.SyntaxKind.CallSignature) names.push("(call)");
    else if (m.kind === ts.SyntaxKind.ConstructSignature || m.kind === ts.SyntaxKind.Constructor) names.push("constructor");
    else if (m.kind === ts.SyntaxKind.IndexSignature) names.push("[index]");
  }
  return [...new Set(names)];
}
const SIG_CAP = 1500;
// signature text without comments, export/declare keywords or layout whitespace
const cleanSig = (s) => collapse(s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^[ \t]*\/\/.*$/gm, ""))
  .replace(/^export\s+(default\s+)?/, "").replace(/^declare\s+/, "");
function sigOf(d) {
  const sf = d.getSourceFile();
  if (ts.isVariableDeclaration(d)) return `${kindOf(d)} ${d.getText(sf)}`;
  if (ts.isInterfaceDeclaration(d) || ts.isClassDeclaration(d)) {
    const head = sf.text.slice(d.getStart(sf), d.members.pos).trim();
    return `${head} … }`;
  }
  if (ts.isModuleDeclaration(d)) return `namespace ${d.name.getText(sf)} { … }`;
  if (ts.isSourceFile(d)) return "";
  return d.getText(sf);
}
function docAndTags(sym) {
  let doc = "", tags = [];
  try { doc = ts.displayPartsToString(sym.getDocumentationComment(checker)); } catch {}
  try { tags = sym.getJsDocTags(checker).map((t) => ({ name: t.name, text: ts.displayPartsToString(t.text || []).trim() })); } catch {}
  return { doc, tags };
}
function fileDoc(sf) {
  const st = sf.statements[0];
  if (!st) return {};
  const ranges = ts.getLeadingCommentRanges(sf.text, st.pos) || [];
  const jsdocs = ranges.filter((r) => sf.text.startsWith("/**", r.pos)).map((r) => sf.text.slice(r.pos, r.end));
  if (!jsdocs.length) return {};
  const first = jsdocs[0];
  const isModuleDoc = jsdocs.length > 1 || /@module|@packageDocumentation|@fileoverview/.test(first) ||
    ts.isImportDeclaration(st) || (ts.isExportDeclaration(st) && st.moduleSpecifier);
  if (!isModuleDoc) return {};
  const body = first.replace(/^\/\*\*|\*\/$/g, "").split("\n").map((l) => l.replace(/^\s*\* ?/, "")).join("\n");
  const [text] = body.split(/\n\s*@/);
  const tag = (n) => { const m = body.match(new RegExp(`@${n}\\s+([^\\n]*)`)); return m ? m[1].trim() : undefined; };
  return { doc: firstParagraph(text, 600), stability: tag("stability"), since: tag("since"), experimental: /@experimental\b/.test(body) || undefined };
}

// ---------- walk ----------
const rows = [];
const byKey = new Map(); // declaration key -> row
const modules = [];
const nsTargetModule = new Map(); // file -> module name it is listed under
for (const e of ordered) nsTargetModule.set(path.resolve(e.file), e.module);

function declKey(sym) {
  const d = sym.declarations && sym.declarations[0];
  return d ? `${d.getSourceFile().fileName}:${d.pos}:${sym.name}` : `nodecl:${sym.name}`;
}
function addRow(module, name, sym, how) {
  const key = declKey(sym);
  const prev = byKey.get(key);
  if (prev) {
    const ref = prev.name === name ? module : `${module}#${name}`;
    if (prev.module !== module && !prev.also_from.includes(ref)) prev.also_from.push(ref);
    return;
  }
  const decls = sym.declarations || [];
  const kinds = [...new Set(decls.map(kindOf))];
  let sig = decls.filter((d) => !ts.isSourceFile(d)).map(sigOf).map(cleanSig).join("\n");
  const sigLen = sig.length;
  if (sig.length > SIG_CAP) sig = sig.slice(0, SIG_CAP) + " …";
  const { doc, tags } = docAndTags(sym);
  const tag = (n) => tags.filter((t) => t.name === n);
  const dep = decls[0] ? tag("deprecated")[0] : undefined;
  const d0 = decls[0];
  const row = {
    id: `${module}#${name}`, package: pkgName, version, module, name,
    kind: kinds.join("|") || "unknown",
    signature: sig,
    ...(sigLen > SIG_CAP ? { signature_chars: sigLen } : {}),
    ...(decls.some((d) => d.members || (ts.isModuleDeclaration(d) && d.body)) ? { members: [...new Set(decls.flatMap(memberNames))].slice(0, 80) } : {}),
    doc: firstParagraph(doc),
    deprecated: dep ? (dep.text || true) : false,
    experimental: tags.some((t) => ["experimental", "alpha", "beta", "internal"].includes(t.name)) ? tags.filter((t) => ["experimental", "alpha", "beta", "internal"].includes(t.name)).map((t) => t.name).join(",") : false,
    ...(tag("stability")[0] ? { stability: tag("stability")[0].text } : {}),
    ...(tag("since")[0] ? { since: tag("since")[0].text } : {}),
    ...(tag("category")[0] ? { category: tag("category")[0].text } : {}),
    entry: how,
    decl: d0 ? `${relFromPkg(d0.getSourceFile().fileName)}:${d0.getSourceFile().getLineAndCharacterOfPosition(d0.getStart()).line + 1}` : "",
    ...(d0 && depOf(d0.getSourceFile().fileName) ? { from_dependency: depOf(d0.getSourceFile().fileName) } : {}),
    also_from: [],
  };
  byKey.set(key, row);
  rows.push(row);
}

function visitModuleSymbol(module, msym, how, depth) {
  let exps = [];
  try { exps = checker.getExportsOfModule(msym); } catch (err) { console.error(`  ${module}: ${err.message}`); }
  for (const s of exps) {
    const name = s.name;
    let target = s;
    if (s.flags & ts.SymbolFlags.Alias) { try { target = checker.getAliasedSymbol(s); } catch {} }
    const d0 = target.declarations && target.declarations[0];
    if (d0 && ts.isSourceFile(d0)) { // export * as name from "./file"
      const f = path.resolve(d0.fileName);
      const known = nsTargetModule.get(f);
      const key = `ns:${f}`;
      const prev = byKey.get(key);
      if (prev) { const ref = `${module}#${name}`; if (prev.id !== ref) prev.also_from.push(ref); continue; }
      const sub = known || `${module}/${name}`;
      const fd = fileDoc(d0);
      const row = { id: `${module}#${name}`, package: pkgName, version, module, name, kind: "namespace",
        signature: `export * as ${name} from "${sub}"`, doc: fd.doc || "", deprecated: false, experimental: fd.experimental ? "experimental" : false,
        ...(fd.stability ? { stability: fd.stability } : {}), entry: how, namespace_of: sub,
        decl: relFromPkg(d0.fileName), ...(depOf(d0.fileName) ? { from_dependency: depOf(d0.fileName) } : {}), also_from: [] };
      byKey.set(key, row); rows.push(row);
      if (!known && depth < 4) {
        nsTargetModule.set(f, sub);
        modules.push({ module: sub, file: relFromPkg(d0.fileName), entry: "namespace", ...fd });
        visitModuleSymbol(sub, target, "namespace", depth + 1);
      }
      continue;
    }
    addRow(module, name, target, how);
  }
}

const seenFiles = new Set();
for (const e of ordered) {
  const sf = program.getSourceFile(e.file);
  if (!sf) { skipped.push({ subpath: e.subpath, reason: "not loaded" }); continue; }
  const how = e.explicit ? "explicit" : "wildcard";
  const msym = checker.getSymbolAtLocation(sf);
  const fd = fileDoc(sf);
  if (msym) {
    if (seenFiles.has(sf.fileName)) { modules.push({ module: e.module, file: relFromPkg(sf.fileName), entry: how, same_as: fileToModule.get(path.resolve(sf.fileName)) }); continue; }
    seenFiles.add(sf.fileName);
    modules.push({ module: e.module, file: relFromPkg(sf.fileName), entry: how, ...fd });
    visitModuleSymbol(e.module, msym, how, 0);
    continue;
  }
  // ambient file: globals + declare module "x" blocks
  const globalModule = `${pkgName} (global)`;
  modules.push({ module: globalModule, file: relFromPkg(sf.fileName), entry: how, ...fd });
  for (const st of sf.statements) {
    if (ts.isModuleDeclaration(st) && ts.isStringLiteral(st.name)) {
      const ms = checker.getSymbolAtLocation(st.name);
      const name = st.name.text;
      if (ms) { modules.push({ module: name, file: relFromPkg(sf.fileName), entry: "ambient" }); visitModuleSymbol(name, ms, "ambient", 0); }
      continue;
    }
    const names = ts.isVariableStatement(st) ? st.declarationList.declarations.map((d) => d.name) : st.name ? [st.name] : [];
    for (const n of names) {
      const s = checker.getSymbolAtLocation(n);
      if (s) addRow(globalModule, s.name, s, "global");
    }
  }
}

// ---------- write ----------
const slug = pkgName.replace(/^@/, "").replace("/", "-");
fs.mkdirSync(outDir, { recursive: true });
const base = path.join(outDir, `${slug}@${version}`);
fs.writeFileSync(`${base}.jsonl`, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
for (const m of modules) m.exports = rows.filter((r) => r.module === m.module).length;
fs.writeFileSync(`${base}.modules.jsonl`, modules.map((m) => JSON.stringify(m)).join("\n") + "\n");
let integrity, resolved;
try {
  const lock = JSON.parse(fs.readFileSync(path.join(sandbox, "package-lock.json"), "utf8"));
  const ent = lock.packages && lock.packages[`node_modules/${pkgName}`];
  if (ent) { integrity = ent.integrity; resolved = ent.resolved; }
} catch {}
const kinds = {};
for (const r of rows) kinds[r.kind] = (kinds[r.kind] || 0) + 1;
const meta = {
  package: pkgName, version, integrity, tarball: resolved, typescript: ts.version,
  generated_at: new Date().toISOString(), entries: ordered.length,
  explicit_entries: ordered.filter((e) => e.explicit).length, modules: modules.length, exports: rows.length,
  deprecated: rows.filter((r) => r.deprecated).length, experimental: rows.filter((r) => r.experimental).length,
  from_dependency: rows.filter((r) => r.from_dependency).length, kinds, skipped,
};
fs.writeFileSync(`${base}.meta.json`, JSON.stringify(meta, null, 2) + "\n");
console.log(`${pkgName}@${version}: ${rows.length} exports in ${modules.length} modules (${ordered.length} entries) -> ${path.relative(process.cwd(), base)}.jsonl`);
