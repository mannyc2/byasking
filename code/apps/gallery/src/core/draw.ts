/** Draws the same thing on the web and iOS from one description, where the two take the same options. */
import * as Ios from "@tutor/design-system/native"
import type { PressableOptions, RowOptions, StackOptions, TextOptions } from "@tutor/design-system/options"
import * as Web from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Ctx, IosTags, IosView, Sync, WebTags, WebView } from "./define.ts"

/** A view that hasn't said which platform it's for. It isn't bare text, which iOS only takes inside a `Text`. */
export type Drawn = Exclude<WebView, View.Text | null>

/** What both platforms take, where the web takes text as content and iOS doesn't. */
type Shared<Arg> = [Arg] extends [string]
  ? Arg
  : string extends Arg
    ? Drawn | null | Exclude<Arg, View.Input<Sync>> | Extract<Arg, undefined>
    : Arg extends ReadonlyArray<infer Item>
      ? string extends Item
        ? ReadonlyArray<Drawn | null>
        : Arg
      : Arg
type SharedArgs<Args extends ReadonlyArray<unknown>> = { -readonly [Index in keyof Args]: Shared<Args[Index]> }

type Child = Drawn | string | false | null | undefined

interface Holder {
  readonly key: (key: string) => Holder
  readonly children: (...children: ReadonlyArray<Child | ReadonlyArray<Child>>) => Drawn
}

/** What both platforms have, under one name. */
export interface Ui {
  readonly Stack: (options?: StackOptions) => Holder
  readonly Row: (options?: RowOptions) => Holder
  readonly Text: (options?: TextOptions) => Holder
  /** Text inside a line. iOS has one kind of text for both. */
  readonly Span: (options?: TextOptions) => Holder
  readonly Pressable: (options: PressableOptions<Sync>) => ReturnType<typeof Web.Pressable<Sync>>
  /** A component that has a web and an iOS version, given its options and what goes in it. */
  readonly draw: <Args extends ReadonlyArray<unknown>, View extends WebView>(
    web: (h: WebTags, ...args: Args) => View,
    ios: (h: IosTags, options: NoInfer<Args[0]>, ...content: ReadonlyArray<never>) => IosView,
    ...args: NoInfer<SharedArgs<Args>>
  ) => View
}

const webUi = (h: WebTags): Ui => ({
  Stack: (options) => Web.Stack(h, options),
  Row: (options) => Web.Row(h, options),
  Text: (options) => Web.Text(h, options),
  Span: (options) => Web.Span(h, options),
  Pressable: (options) => Web.Pressable(h, options),
  // SAFETY: `SharedArgs` only takes away what iOS can't draw, so these are still what the web version takes.
  draw: (web, _ios, ...args) =>
    (web as (h: WebTags, ...args: ReadonlyArray<unknown>) => ReturnType<typeof web>)(h, ...args)
})

const iosUi = (h: IosTags) => {
  const ui: Record<keyof Ui, unknown> = {
    Stack: (options?: StackOptions) => Ios.Stack(h, options),
    Row: (options?: RowOptions) => Ios.Row(h, options),
    Text: (options?: TextOptions) => Ios.Text(h, options),
    Span: (options?: TextOptions) => Ios.Text(h, options),
    Pressable: (options: PressableOptions<Sync>) => Ios.Pressable(h, options),
    draw: (
      _web: unknown,
      ios: (h: IosTags, ...args: ReadonlyArray<unknown>) => IosView,
      ...args: ReadonlyArray<unknown>
    ) => ios(h, ...args)
  }
  // SAFETY: a `Drawn` made here only ever goes into these same iOS views, and `composed` gives it back as one.
  return ui as unknown as Ui
}

/** One drawing for both platforms. */
export const composed = (draw: (ui: Ui, ctx: Ctx) => Drawn) => ({
  renderWeb: (h: WebTags, ctx: Ctx) => draw(webUi(h), ctx),
  renderNative: (h: IosTags, ctx: Ctx) => draw(iosUi(h), ctx)
})

/** A component by itself, with the same options on both platforms. */
export const drawn = <Options>(
  web: (h: WebTags, options: Options) => WebView,
  ios: (h: IosTags, options: NoInfer<Options>) => IosView,
  options: (ctx: Ctx) => NoInfer<Options>
) => ({
  renderWeb: (h: WebTags, ctx: Ctx) => web(h, options(ctx)),
  renderNative: (h: IosTags, ctx: Ctx) => ios(h, options(ctx))
})

/** Something that covers the page, after the button that opens it. */
export const drawnBehind = <Options>(
  button: (ctx: Ctx) => PressableOptions<Sync>,
  web: (h: WebTags, options: Options) => WebView,
  ios: (h: IosTags, options: NoInfer<Options>) => Exclude<IosView, View.Text>,
  options: (ctx: Ctx) => NoInfer<Options>,
  iosStack?: StackOptions
) => ({
  renderWeb: (h: WebTags, ctx: Ctx) => Web.Row(h).children(Web.Pressable(h, button(ctx)), web(h, options(ctx))),
  renderNative: (h: IosTags, ctx: Ctx) =>
    Ios.Stack(h, iosStack).children(Ios.Pressable(h, button(ctx)), ios(h, options(ctx)))
})
