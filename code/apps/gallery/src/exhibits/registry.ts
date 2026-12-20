import { Schema } from "effect"
import { ExhibitGroup, ExhibitMeta } from "../core/exhibit.ts"
import manifest from "./manifest.json" with { type: "json" }

export const EXHIBIT_GROUPS = ExhibitGroup.literals

/**
 * Every exhibit, as its own file describes it. `manifest.json` is written from `loaders.ts`, so that listing the
 * exhibits doesn't load their code, and `test/manifest.test.ts` checks that the two agree.
 */
export const EXHIBITS: ReadonlyArray<ExhibitMeta> = Schema.decodeUnknownSync(Schema.Array(ExhibitMeta))(manifest)

export const DEFAULT_EXHIBIT = "session-stage"

export const exhibitById = (id: string): ExhibitMeta | undefined => EXHIBITS.find((e) => e.id === id)

export const exhibitsByGroup = (group: ExhibitGroup, query: string): ReadonlyArray<ExhibitMeta> => {
  const needle = query.trim().toLowerCase()
  return EXHIBITS.filter(
    (e) =>
      e.group === group &&
      (needle === "" ||
        e.title.toLowerCase().includes(needle) ||
        e.summary.toLowerCase().includes(needle) ||
        e.id.toLowerCase().includes(needle))
  )
}
