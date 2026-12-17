# API ceremony

Every public export of every library the tutor plans to use, in one place, with a line per export for how we will (or won't) use it. We walk through it library by library and write our decisions down next to the API they're about.

## Layout

| Path | What | Who writes it |
|---|---|---|
| `libraries.json` | The libraries, pinned versions, firm or candidate, and which design doc names each one | by hand |
| `index/<slug>@<version>.jsonl` | One row per export: `id`, `module`, `name`, `kind`, `signature`, `doc`, `deprecated`, `experimental`, `stability`, `since`, `decl`, `from_dependency`, `also_from` | `tools/export-api.mjs` |
| `index/<slug>@<version>.modules.jsonl` | One row per module (import path) with its doc and export count | `tools/export-api.mjs` |
| `index/<slug>@<version>.meta.json` | npm integrity hash, tarball, TypeScript version, counts, anything skipped | `tools/export-api.mjs` |
| `notes/<slug>.jsonl` | **Our decisions.** One row per export or module we have something to say about | by hand, pre-filled by `tools/seed-usage.mjs` |
| `usage/m0.json` | Every library export the tutor's own code uses, with file and line | `tools/m0-usage.mjs` |
| `questions/<topic>.md` | Choices only the owner can make, each with a recommended answer and whether it is settled | by hand |
| `view/<slug>.md`, `view/SUMMARY.md` | Index and notes joined into a readable page per library | `tools/render.mjs` |
| `sources/` | Frozen copies of design docs the seeder cites (the system design Claude Doc, rev 23) | by hand |
| `seeds.json` | Which files the seeder scans and how much weight each gets | by hand |

`<slug>` is the package name without a leading `@` and with `/` turned into `-` (so `@alchemy.run/cloudflare` is `alchemy.run-cloudflare`).

## The notes format, and why

```jsonl
{"id":"effect/Schema#Struct","status":"use","where":["domain","core"],"how":"All domain records.","source":["system design (rev 23) §Domain"]}
{"id":"effect/unstable/workflow","status":"avoid","where":[],"how":"Design keeps durable state in the DO instead.","source":[],"decided":"2026-12-16"}
```

- **`id`** is `module#name`, the same id the index uses. An id with no `#` is a whole module and sets the default for every export in it and in its sub-modules (the nearest one with a note wins), so we can say "skip all of `effect/Graph`" in one line and only list the exceptions.
- **`status`** is one of `use` (we will call it), `maybe` (plausible, not settled), `skip` (not needed), `avoid` (actively don't, with a reason), or `unknown`. No row means unknown.
- **`where`** names the repo packages from the system design layout: `capability`, `domain`, `scheduler`, `core`, `learner-store`, `auth`, `notifications`, `agent`, `apps/api`, `apps/web`, `apps/cli`, `apps/infra`, `tests`.
- **`how`** is free text: the pattern, the gotcha, the alternative we chose.
- **`source`** lists where the use was seen (file and line or doc section). Pre-filled rows carry this so they can be checked.
- **`decided`** is the date we agreed it. Rows without it are proposals. The seeder never touches a row that has `decided`.

Why this shape:

- **Facts and opinions live apart.** The index is regenerated on every version bump and can be thrown away; the notes are what we wrote and are never overwritten. A version bump shows up as a diff in `index/`, and any note whose export disappeared is listed at the bottom of its `view/` page.
- **One JSON object per line, sorted by id.** Git diffs are a line per decision, merges rarely conflict, and `jq`/`rg` work on it directly. It is easy to read aloud and talk through a line at a time.
- **Only what we have an opinion on.** 28,000 exports with a blank row each would bury the decisions. Module-level defaults keep the notes short.

## Re-running

```sh
cd tools && npm install                         # just typescript 5.9.3
node run-all.mjs --sandbox /tmp/api-sandbox     # installs every library with --ignore-scripts, writes index/
node seed-usage.mjs --sandbox /tmp/api-sandbox  # pre-fills notes/ from seeds.json (keeps decided rows)
node m0-usage.mjs --sandbox /tmp/api-sandbox --repo ../../../tutor   # what the code uses, writes usage/m0.json
node render.mjs                                 # writes view/
```

`export-api.mjs` also runs on its own for one package: `node export-api.mjs <pkg>@<version> --sandbox <dir> --out ../index --install`.

Keep the sandbox outside this folder. Installed packages are untrusted code, so installs run with `--ignore-scripts` and nothing from them is executed; the tools only read their `.d.ts` files with the TypeScript compiler.

To bump a version: change it in `libraries.json`, re-run the four steps, and review the `index/` diff and the "Notes with no matching export" section of the view.

## How the export list is built

- Entry points come from the package's `exports` map (wildcards expanded, `null` exclusions honoured), falling back to `types`/`main`. Each is read from its `.d.ts`.
- An API reachable from several import paths is listed once, under its explicit entry with the shortest path; the others go in `also_from`. `export * as X` becomes a namespace row pointing at the module it re-exports.
- Re-exports from another package keep `from_dependency` so they can be filtered out (most of `better-auth` and `@effect/vitest` is like this).
- Global and `declare module "x"` declarations (for example `@cloudflare/workers-types` and `cloudflare:workers`) are listed under `<pkg> (global)` and the declared module name.
- Doc text is the first paragraph of the JSDoc. Stability and experimental flags come from `@stability`, `@experimental`, `@alpha`, `@beta` and `@internal` tags, and from `unstable` in the path.
