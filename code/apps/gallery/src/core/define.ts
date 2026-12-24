/** How an exhibit's own file describes it: what most of them share is filled in here. */
import type { Native } from "@effect/ui-native"
import type { Router, View } from "effect/ui"
import type { Html } from "effect/ui/html"
import {
  type Exhibit,
  type ExhibitGroup,
  type ExhibitMeta,
  type RenderContext,
  type StateCase,
  type VariantAxis,
  type VariantOption
} from "./exhibit.ts"
import type { SurfaceId } from "./surfaces.ts"

declare const SyncTypeId: unique symbol
/** The only message an exhibit sends. It comes from `ctx`, and moves every frame to another state or variant. */
export interface Sync {
  readonly [SyncTypeId]: true
}

export type WebTags = Html.H<Sync>
export type IosTags = Native.Tags<Sync>
/** What a component draws. Some draw nothing in some states, though no exhibit is ever nothing but one of those. */
export type WebView = View.Content<Sync, never> | null
export type IosView = View.Content<Sync, Router.Router> | null

/** What a drawing is given, with short ways to read the state and variants and to move between them. */
export interface Ctx extends RenderContext<Sync> {
  /** A component's `key`, unique among the drawings on the page. */
  readonly key: (name: string) => string
  /** A press that moves to another state. */
  readonly to: (state: string) => Sync
  /** A press that picks another option of one variant. */
  readonly pick: (key: string, value: string) => Sync
  /** A press that does nothing here. */
  readonly stay: Sync
  /** The state, where it's one of `states`. */
  readonly stateIn: <const State extends string>(states: ReadonlyArray<State>) => State | undefined
  /** The option a variant is on, as one of the values the component takes. The first is the fallback. */
  readonly option: <const Value extends string>(key: string, values: readonly [Value, ...ReadonlyArray<Value>]) => Value
  /** The same drawing in another state, or under another name. */
  readonly with: (change: Partial<Pick<RenderContext<Sync>, "instance" | "state" | "variants">>) => Ctx
}

const contextOf = (ctx: RenderContext<Sync>): Ctx => ({
  ...ctx,
  key: (name) => `${name}:${ctx.instance}`,
  to: (state) => ctx.onSync({ state }),
  pick: (key, value) => ctx.onSync({ variants: { ...ctx.variants, [key]: value } }),
  stay: ctx.onSync({}),
  stateIn: (states) => states.find((state) => state === ctx.state),
  option: (key, values) => values.find((value) => value === ctx.variants[key]) ?? values[0],
  with: (change) => contextOf({ ...ctx, ...change })
})

type DrawWeb = (h: WebTags, ctx: Ctx) => WebView

/** The states by id. */
export type StateCases = Readonly<Record<string, readonly [label: string, description: string]>>

export interface ExhibitSpec extends Omit<ExhibitMeta, "kind" | "variants" | "states" | "surfaces"> {
  /** What the group's exhibits are, unless given. */
  readonly kind?: ExhibitMeta["kind"]
  readonly variants?: ReadonlyArray<VariantAxis>
  readonly states: StateCases | ReadonlyArray<StateCase>
  /** `false` for what an agent's app never shows. */
  readonly mcp?: false
  readonly renderWeb: DrawWeb
  readonly renderMatrix?: DrawWeb
  readonly renderTerminal?: DrawWeb
  readonly renderNative?: (h: IosTags, ctx: Ctx) => IosView
}

const kinds: Readonly<Record<ExhibitGroup, ExhibitMeta["kind"]>> = {
  Screens: "screen",
  Session: "component",
  Components: "component",
  Primitives: "primitive",
  Fields: "primitive",
  Overlays: "primitive",
  Tokens: "token"
}

const isListed = <Item, Keyed>(items: Keyed | ReadonlyArray<Item>): items is ReadonlyArray<Item> => Array.isArray(items)

const statesOf = (states: ExhibitSpec["states"]): ReadonlyArray<StateCase> =>
  isListed(states) ? states : Object.entries(states).map(([id, [label, description]]) => ({ id, label, description }))

/** An exhibit from its description. The surfaces are the ones it can draw. */
export const defineExhibit = (spec: ExhibitSpec): Exhibit => {
  const { mcp, renderMatrix, renderNative, renderTerminal, renderWeb, ...meta } = spec
  const surfaces: ReadonlyArray<SurfaceId | false> = [
    "web-desktop",
    mcp !== false && "mcp-inline",
    renderTerminal !== undefined && "terminal",
    "web-phone",
    renderNative !== undefined && "ios"
  ]
  const exhibit = {
    kind: kinds[meta.group],
    variants: [],
    ...meta,
    states: statesOf(meta.states),
    surfaces: surfaces.filter((surface) => surface !== false),
    renderWeb: withContext(renderWeb),
    renderMatrix: renderMatrix && withContext(renderMatrix),
    renderTerminal: renderTerminal && withContext(renderTerminal),
    renderNative: renderNative && withContext(renderNative)
  }
  // SAFETY: every message in the drawing came from the `onSync` it was given, so it holds the caller's own messages.
  return exhibit as unknown as Exhibit
}

const withContext =
  <H, V>(draw: (h: H, ctx: Ctx) => V) =>
  (h: H, ctx: RenderContext<Sync>): V =>
    draw(h, contextOf(ctx))

/**
 * One variant axis from its options by value, or from a list whose values aren't fit for that, as whole numbers sort
 * themselves. The first is the default, unless given.
 */
export const axis = (
  key: string,
  label: string,
  options: Readonly<Record<string, string>> | ReadonlyArray<VariantOption>,
  defaultValue?: string
): VariantAxis => {
  const listed = isListed(options)
    ? options
    : Object.entries(options).map(([value, words]) => ({ value, label: words }))
  return {
    key,
    label,
    defaultValue: defaultValue ?? listed[0]?.value ?? "",
    options: listed.map(({ label: words, value }) => ({ value, label: words }))
  }
}
