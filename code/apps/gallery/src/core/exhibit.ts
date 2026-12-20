import type { Native } from "@effect/ui-native"
import { Schema } from "effect"
import type { Router, View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { SyncChange } from "./protocol.ts"
import { SurfaceId, type ThemeName, ViewportId } from "./surfaces.ts"

export const ExhibitGroup = Schema.Literals([
  "Screens",
  "Session",
  "Components",
  "Primitives",
  "Fields",
  "Overlays",
  "Tokens"
])
export type ExhibitGroup = typeof ExhibitGroup.Type

export const VariantOption = Schema.Struct({ value: Schema.String, label: Schema.String })
export interface VariantOption extends Schema.Schema.Type<typeof VariantOption> {}

export const VariantAxis = Schema.Struct({
  key: Schema.String,
  label: Schema.String,
  options: Schema.Array(VariantOption),
  defaultValue: Schema.String
})
export interface VariantAxis extends Schema.Schema.Type<typeof VariantAxis> {}

export const StateCase = Schema.Struct({ id: Schema.String, label: Schema.String, description: Schema.String })
export interface StateCase extends Schema.Schema.Type<typeof StateCase> {}

/** What the gallery says about an exhibit. It's all the shell needs, so only a frame loads the code that draws one. */
export const ExhibitMeta = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  group: ExhibitGroup,
  kind: Schema.Literals(["token", "primitive", "component", "screen"]),
  summary: Schema.String,
  code: Schema.optional(Schema.Array(Schema.String)),
  variants: Schema.Array(VariantAxis),
  states: Schema.Array(StateCase),
  surfaces: Schema.Array(SurfaceId),
  defaultViewport: ViewportId,
  /** It opens over the whole page, so its states can't share one. */
  coversPage: Schema.optional(Schema.Boolean),
  /** The state that shows its variants, where the first one hides them: a menu's are only seen once it's open. */
  variantState: Schema.optional(Schema.String)
})
export interface ExhibitMeta extends Schema.Schema.Type<typeof ExhibitMeta> {}

export type VariantValues = Readonly<Record<string, string>>

export interface RenderContext<M> {
  /** Names this drawing among others on the same page. A component with a `key` needs it in there, to stay unique. */
  readonly instance: string
  readonly surface: SurfaceId
  readonly theme: ThemeName
  readonly state: string
  readonly variants: VariantValues
  /** This frame's own address, for a link that mustn't lead out of it. */
  readonly here?: string | undefined
  readonly onSync: (change: SyncChange) => M
}

export interface Exhibit extends ExhibitMeta {
  readonly renderWeb: <M>(h: Html.H<M>, ctx: RenderContext<M>) => View.Content<M, never>
  readonly renderMatrix?: (<M>(h: Html.H<M>, ctx: RenderContext<M>) => View.Content<M, never>) | undefined
  readonly renderTerminal?: (<M>(h: Html.H<M>, ctx: RenderContext<M>) => View.Content<M, never>) | undefined
  /** The real iOS view, built from the native primitives. */
  readonly renderNative?: (<M>(h: Native.Tags<M>, ctx: RenderContext<M>) => View.Content<M, Router.Router>) | undefined
}

/**
 * What a frame shows. `live` runs the component itself. `native` is the real iOS view with a browser drawing it.
 * `mockup` is HTML made to look like a surface we haven't built the view for yet.
 */
export type SurfaceSource = "live" | "native" | "mockup"

export const sourceOf = (surface: SurfaceId): SurfaceSource => {
  if (surface === "ios") return "native"
  return surface === "terminal" ? "mockup" : "live"
}

/** Names an exhibit's shape, so its render functions get their types. `test/exhibits.test.ts` checks the rest. */
export const defineExhibit = (exhibit: Exhibit): Exhibit => exhibit

export const defaultVariants = (exhibit: ExhibitMeta): VariantValues =>
  Object.fromEntries(exhibit.variants.map((axis) => [axis.key, axis.defaultValue]))

export const resolveVariants = (exhibit: ExhibitMeta, overrides: VariantValues): VariantValues => {
  const resolved: Record<string, string> = {}
  for (const axis of exhibit.variants) {
    const candidate = overrides[axis.key]
    const valid = candidate !== undefined && axis.options.some((opt) => opt.value === candidate)
    resolved[axis.key] = valid ? candidate : axis.defaultValue
  }
  return resolved
}

export const defaultState = (exhibit: ExhibitMeta): string => exhibit.states[0]?.id ?? "default"

export const resolveState = (exhibit: ExhibitMeta, candidate: string | undefined): string => {
  if (candidate !== undefined && exhibit.states.some((s) => s.id === candidate)) return candidate
  return defaultState(exhibit)
}

export const variantValue = (variants: VariantValues, key: string, fallback: string): string =>
  variants[key] ?? fallback
