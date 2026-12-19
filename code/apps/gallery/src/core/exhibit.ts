import type { Native } from "@effect/ui-native"
import type { Router, View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { SyncChange } from "./protocol.ts"
import type { SurfaceId, ThemeName, ViewportId } from "./surfaces.ts"

export type ExhibitGroup = "Tokens" | "Primitives" | "Fields" | "Overlays" | "Session" | "Components" | "Screens"
export type ExhibitKind = "token" | "primitive" | "component" | "screen"

export interface VariantOption {
  readonly value: string
  readonly label: string
}

export interface VariantAxis {
  readonly key: string
  readonly label: string
  readonly options: ReadonlyArray<VariantOption>
  readonly defaultValue: string
}

export interface StateCase {
  readonly id: string
  readonly label: string
  readonly description: string
}

export type VariantValues = Readonly<Record<string, string>>

export interface RenderContext<M> {
  /** Names this drawing among others on the same page. A component with a `key` needs it in there, to stay unique. */
  readonly instance: string
  readonly surface: SurfaceId
  readonly theme: ThemeName
  readonly state: string
  readonly variants: VariantValues
  readonly onSync: (change: SyncChange) => M
}

export interface Exhibit {
  readonly id: string
  readonly title: string
  readonly group: ExhibitGroup
  readonly kind: ExhibitKind
  readonly summary: string
  readonly code?: ReadonlyArray<string> | undefined
  readonly variants: ReadonlyArray<VariantAxis>
  readonly states: ReadonlyArray<StateCase>
  readonly surfaces: ReadonlyArray<SurfaceId>
  readonly defaultViewport: ViewportId
  /** It opens over the whole page, so its states can't share one. */
  readonly coversPage?: boolean
  readonly renderWeb: <M>(h: Html.H<M>, ctx: RenderContext<M>) => View.Content<M, never>
  readonly renderMatrix?: (<M>(h: Html.H<M>, ctx: RenderContext<M>) => View.Content<M, never>) | undefined
  readonly renderTerminal?: (<M>(h: Html.H<M>, ctx: RenderContext<M>) => View.Content<M, never>) | undefined
  /** The real iOS view, built from the native primitives. */
  readonly renderNative?: (<M>(h: Native.Tags<M>, ctx: RenderContext<M>) => View.Content<M, Router.Router>) | undefined
  /** A mock-up of the iOS view, drawn with web primitives, until there's a real one. */
  readonly renderIos?: (<M>(h: Html.H<M>, ctx: RenderContext<M>) => View.Content<M, never>) | undefined
}

/**
 * What a frame shows. `live` runs the component itself. `native` is the real iOS view with a browser drawing it.
 * `mockup` is HTML made to look like a surface we haven't built the view for yet.
 */
export type SurfaceSource = "live" | "native" | "mockup"

export const sourceOf = (exhibit: Exhibit, surface: SurfaceId): SurfaceSource => {
  if (surface === "ios") return exhibit.renderNative === undefined ? "mockup" : "native"
  return surface === "terminal" ? "mockup" : "live"
}

/** Names an exhibit's shape, so its render functions get their types. `test/exhibits.test.ts` checks the rest. */
export const defineExhibit = (exhibit: Exhibit): Exhibit => exhibit

export const defaultVariants = (exhibit: Exhibit): VariantValues =>
  Object.fromEntries(exhibit.variants.map((axis) => [axis.key, axis.defaultValue]))

export const resolveVariants = (exhibit: Exhibit, overrides: VariantValues): VariantValues => {
  const resolved: Record<string, string> = {}
  for (const axis of exhibit.variants) {
    const candidate = overrides[axis.key]
    const valid = candidate !== undefined && axis.options.some((opt) => opt.value === candidate)
    resolved[axis.key] = valid ? candidate : axis.defaultValue
  }
  return resolved
}

export const defaultState = (exhibit: Exhibit): string => exhibit.states[0]?.id ?? "default"

export const resolveState = (exhibit: Exhibit, candidate: string | undefined): string => {
  if (candidate !== undefined && exhibit.states.some((s) => s.id === candidate)) return candidate
  return defaultState(exhibit)
}

export const variantValue = (variants: VariantValues, key: string, fallback: string): string =>
  variants[key] ?? fallback
