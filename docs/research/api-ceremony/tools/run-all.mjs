#!/usr/bin/env node
// Install every library in ../libraries.json at its pinned version into one sandbox (so types
// resolve across packages the way they will in the app), then export each one's public API.
//
//   node run-all.mjs --sandbox <dir> [--only <name>] [--no-install] [--ts <dir>]
//
// Writes ../index/<slug>@<version>.{jsonl,modules.jsonl,meta.json}. The sandbox gets
// package-lock.json, which pins integrity hashes; nothing runs install scripts.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(here);
const argv = process.argv.slice(2);
const opt = (n) => { const i = argv.indexOf(`--${n}`); return i === -1 ? undefined : argv[i + 1]; };
const sandbox = path.resolve(opt("sandbox") || path.join(process.env.HOME || ".", "api-sandbox"));
const only = opt("only");
const tsDir = opt("ts");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "libraries.json"), "utf8"));

if (!argv.includes("--no-install")) {
  fs.mkdirSync(sandbox, { recursive: true });
  const deps = {};
  for (const l of manifest.libraries) deps[l.name] = l.version;
  for (const t of manifest.tooling) if (/^\d/.test(t.version)) deps[t.name] = t.version;
  fs.writeFileSync(path.join(sandbox, "package.json"), JSON.stringify({ name: "api-ceremony-sandbox", private: true, type: "module", dependencies: deps }, null, 2));
  execFileSync("npm", ["install", "--ignore-scripts", "--legacy-peer-deps", "--no-audit", "--no-fund"], { cwd: sandbox, stdio: "inherit" });
}

for (const l of manifest.libraries) {
  if (only && l.name !== only) continue;
  const args = [path.join(here, "export-api.mjs"), `${l.name}@${l.version}`, "--sandbox", sandbox, "--out", path.join(root, "index")];
  if (tsDir) args.push("--ts", tsDir);
  execFileSync(process.execPath, args, { stdio: "inherit" });
}
