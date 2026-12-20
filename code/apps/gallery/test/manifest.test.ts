import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { expect, it } from "@effect/vitest"
import { Config, Effect, Option, Schema } from "effect"
import { ExhibitMeta } from "../src/core/exhibit.ts"
import { LOADERS } from "../src/exhibits/loaders.ts"

const folder = new URL("../src/exhibits/", import.meta.url)
const path = new URL("manifest.json", folder)
const asked = Config.String("GALLERY_MANIFEST").pipe(Config.option)

/** What each exhibit's file says about it, without the functions that draw it. */
const described = Effect.promise(() => Promise.all(Object.values(LOADERS).map((load) => load()))).pipe(
  Effect.map(Schema.encodeSync(Schema.Array(ExhibitMeta)))
)

it.effect("lists every exhibit the way its own file describes it", () =>
  Effect.gen(function* () {
    const manifest: unknown = JSON.parse(JSON.stringify(yield* described))
    // `pnpm --filter @tutor/gallery manifest` runs this test to write the file it checks.
    if (Option.contains(yield* asked, "write")) writeFileSync(path, JSON.stringify(manifest, null, 2))
    const written: unknown = JSON.parse(readFileSync(path, "utf8"))
    expect(written, "Run `pnpm --filter @tutor/gallery manifest`.").toEqual(manifest)
  })
)

it.effect("loads each exhibit by its own id", () =>
  Effect.gen(function* () {
    expect((yield* described).map(({ id }) => id)).toEqual(Object.keys(LOADERS))
  })
)

const SUPPORT_FILES = new Set([
  "cont-account-index.exhibit.ts",
  "cont-account-shared.exhibit.ts",
  "cont-dashboard-all.exhibit.ts",
  "cont-dashboard-samples.exhibit.ts",
  "cont-session-index.exhibit.ts",
  "cont-session-samples.exhibit.ts"
])

it("leaves no exhibit on disk out of the list", () => {
  const loaders = readFileSync(new URL("loaders.ts", folder), "utf8")
  const onDisk = readdirSync(folder).filter((name) => name.endsWith(".exhibit.ts") && !SUPPORT_FILES.has(name))
  expect(onDisk.filter((name) => !loaders.includes(`import("./${name}")`))).toEqual([])
})
