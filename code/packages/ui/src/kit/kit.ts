/**
 * One view for every surface. A `*.view.ts` is written once, against a `Kit`: the primitives and components each surface
 * draws in its own way, already holding that surface's `h`. `onWeb`, `onNative` and `onTui` turn a view into that surface's
 * component, which the barrels do. A component keeps a file per surface only where its drawing really differs; those
 * files reach a view with `Due(webKit(h), o)`.
 *
 * A view calls its kit `Ui`, with a capital, since it reads like the module the parts would come from.
 */
import type { Native } from "@effect/ui-native"
import type { OpenTui } from "@effect/ui-opentui"
import type * as Options from "@tutor/design-system/options"
import type { Space } from "@tutor/design-system/tokens"
import type { View } from "effect/ui"
import type { AuthCardOptions, AuthCardSlots } from "../auth-card/auth-card.logic.ts"
import type { AvatarOptions } from "../avatar/avatar.logic.ts"
import type { BadgeOptions } from "../badge/badge.logic.ts"
import type { Phrase } from "../caption/caption.logic.ts"
import type { CheckListOptions } from "../check-list/check-list.logic.ts"
import type { ChoiceAnswerOptions } from "../choice-answer/choice-answer.logic.ts"
import type { CodeLineView } from "../code-walk/code-walk.logic.ts"
import type { CourseCardOptions } from "../course-card/course-card.logic.ts"
import type { CourseRosterOptions } from "../course-roster/course-roster.logic.ts"
import type { DataListOptions, DataListRow } from "../data-list/data-list.logic.ts"
import type { EmblemOptions } from "../emblem/emblem.logic.ts"
import type { ItemMenuOptions } from "../item-menu/item-menu.logic.ts"
import type { LevelRingOptions } from "../level-ring/level-ring.logic.ts"
import type { MissingEvidenceOptions } from "../level/level.logic.ts"
import type { MetaItem } from "../meta/meta.logic.ts"
import type { EmptyStateOptions, ErrorStateOptions, PageHeaderOptions, SectionOptions } from "../page/page.logic.ts"
import type { PanelOptions, PanelSlots, PanelTone } from "../panel/panel.logic.ts"
import type { PassageOptions } from "../passage/passage.logic.ts"
import type { StageGraph } from "../stage/parts.logic.ts"
import type { StatOptions } from "../stat/stat.logic.ts"
import type { StatedGuessOptions } from "../stated-guess/stated-guess.logic.ts"
import type { StatusLineOptions } from "../status-line/status-line.logic.ts"
import type { TileOptions } from "../tile/tile.logic.ts"

/** One thing drawn. Words go in a `Text`, as a phone and a terminal need, so a string isn't one. */
export type Piece<M, R = never> = Exclude<View.Content<M, R>, View.Text>

/** What a box holds. */
export type Content<M, R = never> = Native.NoTextInput<M, R>

export interface Drawn<M> extends View.ElementBuilder<M, never, Record<string, unknown>, unknown> {}

export interface Box<M> extends Drawn<M> {
  readonly children: (...content: ReadonlyArray<Content<M>>) => Box<M>
}

export interface Words<M> extends Drawn<M> {
  readonly children: (...words: ReadonlyArray<View.Input<M>>) => Words<M>
}

/** What a surface adds to a part: a class of ours on the web, a style on the others. */
export interface Look {
  readonly web?: string
  /** The web's attributes: mostly `data-*`, which the class's rules read. */
  readonly attrs?: Readonly<Record<string, string | undefined>>
  /** The edge and the fill of a `Panel`, on a phone. On the web the class has them. */
  readonly panel?: PanelTone
  readonly native?: Native.TextStyle
  readonly tui?: OpenTui.TagStyleMap["box"]
}

export type PartRole = "alert" | "article" | "group" | "list" | "region" | "status"

/** One row of `Rows`. */
export interface KitRow<M> {
  readonly key: string
  readonly look?: Look
  readonly content: Content<M>
}

export interface Kit<M> {
  readonly surface: "web" | "native" | "tui"
  readonly look: <B extends Drawn<M>>(part: B, look: Look) => B
  /** Says what a part is, and can name it, for screen readers. */
  readonly named: <B extends Drawn<M>>(part: B, role: PartRole, label?: string) => B

  /** Says more about a part than its name does, for screen readers. */
  readonly described: <B extends Drawn<M>>(part: B, words: string | undefined) => B
  /** Leaves a part out of what screen readers hear. */
  readonly hidden: <B extends Drawn<M>>(part: B) => B

  /** A plain container, for what only a class or a style of ours lays out. */
  readonly Block: (look: Look) => Box<M>
  /** A named part of a page. A phone and a terminal find their way by its heading. */
  readonly Region: (o: { readonly label: string; readonly gap: Space }) => Box<M>
  readonly Stack: (o?: Options.StackOptions) => Box<M>
  readonly Row: (o?: Options.RowOptions) => Box<M>
  readonly Text: (o?: Options.TextOptions) => Words<M>
  /** Words with others beside them in a row, not inside a `Text`. */
  readonly Span: (o?: Options.TextOptions) => Words<M>
  readonly Heading: (level: Options.HeadingLevel, o?: Options.TextOptions) => Words<M>
  readonly Time: (o: Options.TimeOptions) => Drawn<M>
  readonly Mark: (signal: Options.Signal) => Words<M>
  readonly phrases: (says: ReadonlyArray<Phrase>) => ReadonlyArray<Drawn<M> | string>
  readonly Icon: (o: Options.IconOptions) => Drawn<M>
  readonly Divider: (o?: Options.DividerOptions) => Drawn<M>
  readonly Skeleton: (o?: Options.SkeletonOptions) => Drawn<M>
  /** On a phone each is a component, so two in one view need a `key` each. */
  readonly Announce: (o: Options.AnnounceOptions) => Content<M>
  readonly Pressable: (o: Options.PressableOptions<M>) => Drawn<M>
  readonly TextField: (o: Options.TextFieldOptions<M>) => Piece<M>
  readonly CodeField: (o: Options.CodeFieldOptions<M>) => Piece<M>
  readonly ChoiceGroup: <V extends string>(o: Options.ChoiceGroupOptions<M, V>) => Piece<M>
  /** One of many: a menu of the browser's on the web, and a list elsewhere. */
  readonly SelectField: (o: Options.SelectFieldOptions<M, string>) => Piece<M>
  readonly Switch: (o: Options.SwitchOptions<M>) => Piece<M>
  readonly Checkbox: (o: Options.CheckboxOptions<M>) => Piece<M>
  readonly Command: (o: Options.CommandOptions<M>) => Drawn<M>
  readonly Menu: <V extends string>(o: Options.MenuOptions<M, V>) => Piece<M>
  readonly Facts: (o: Options.FactsOptions, facts: ReadonlyArray<Options.Fact<string | Content<M>>>) => Piece<M>
  readonly Meter: (o: Options.MeterOptions) => Piece<M>
  readonly StepList: (o: Options.StepListOptions<M>) => Piece<M>
  readonly LinePlot: (o: Options.LinePlotOptions) => Piece<M>
  readonly BarPlot: (o: Options.BarPlotOptions<M>) => Piece<M>
  readonly Band: (o: Options.BandOptions<M>) => Piece<M>
  readonly Disclosure: (o: Options.DisclosureOptions<M>, content: Content<M>) => Piece<M>
  readonly Peek: (o: Options.PeekOptions<M>, content: Content<M>) => Piece<M>
  readonly Sheet: (o: Options.SheetOptions<M>, content: Content<M>) => Piece<M>
  readonly Dialog: (o: Options.DialogOptions<M>, content: Content<M>, actions: ReadonlyArray<Content<M>>) => Piece<M>

  readonly Badge: (o: BadgeOptions) => Drawn<M>
  readonly ChoiceAnswer: (o: ChoiceAnswerOptions<M>) => Piece<M>
  readonly CodeBlock: (label: string, lines: ReadonlyArray<CodeLineView<M>>) => Piece<M>
  readonly PartsGraph: (graph: StageGraph<M>) => Piece<M>
  readonly ItemMenu: (
    o: ItemMenuOptions<M>,
    content: Content<M>,
    place?: { readonly align?: "center" | "start" }
  ) => Piece<M>
  readonly MissingEvidence: (o: MissingEvidenceOptions) => Piece<M>
  readonly Panel: (o: PanelOptions, content?: Content<M>, slots?: PanelSlots<Content<M>>) => Piece<M>
  readonly Passage: (o: PassageOptions<M>) => Piece<M>
  readonly StatedGuess: (o: StatedGuessOptions<M>) => Piece<M>
  readonly StatusLine: (o: StatusLineOptions) => Piece<M>

  /** Only to look at, so a terminal leaves these out. */
  readonly Avatar: (o: AvatarOptions) => Content<M>
  readonly Emblem: (o: EmblemOptions) => Content<M>

  /** Holds the place of words that are loading, and says so. */
  readonly Loading: (o: Options.SkeletonOptions) => Piece<M>
  /** Fills a scene's `root` while the scene loads: its name for screen readers, and a grey box in its place. */
  readonly loadingIn: (
    root: Box<M>,
    o: { readonly key: string; readonly label: string; readonly height: number }
  ) => Box<M>
  /** Someone's words, over where they're from. `kind` is its class on the web. */
  readonly Quote: (o: { readonly words: string; readonly from: string; readonly kind: string }) => Drawn<M>
  /** Rows a component lays out itself, in one panel. `kind` is their class on the web. */
  readonly Rows: (o: { readonly label: string; readonly kind: string }, rows: ReadonlyArray<KitRow<M>>) => Piece<M>
  /** Keeps a button as wide as its words, where a column would stretch it. A phone's goes the column's whole width. */
  readonly Fit: (content: Content<M>) => Piece<M>
  /** Puts one of our classes round something on the web. The others draw it as it is. */
  readonly Wrap: (web: string, content: Content<M>) => Piece<M>
  /** A card on a page of its own. A terminal has the page to itself, so there it's a heading and the words. */
  readonly AuthCard: (o: AuthCardOptions, content: Content<M>, slots?: AuthCardSlots<Content<M>>) => Piece<M>
  readonly CheckList: (o: CheckListOptions) => Piece<M>
  /** A screen's main button: as wide as its card on the web, and as tall as a thumb wants on a phone. */
  readonly MainButton: (o: Options.PressableOptions<M>) => Piece<M>
  /** A no and a yes, side by side in equal halves. A terminal lists them, with the yes first. */
  readonly Pair: (no: Options.PressableOptions<M>, yes: Options.PressableOptions<M>) => Piece<M>
}

/** What the web and a phone have besides: pictures and edges. */
export interface ScreenKit<M> extends Kit<M> {
  readonly ScreenReaderOnly: () => Words<M>
  readonly Meta: (items: ReadonlyArray<MetaItem>) => Piece<M>
  readonly Stats: (stats: ReadonlyArray<StatOptions>) => Piece<M>
  readonly BrandMark: (o?: { readonly size?: "regular" | "large" }) => Content<M>
  readonly LevelRing: (o: LevelRingOptions) => Content<M>
  readonly Tile: (o: TileOptions) => Content<M>
  readonly Box: (o: Options.BoxOptions) => Box<M>
  /** Characters to copy exactly. */
  readonly Code: () => Words<M>
}

/** What can take the learner somewhere. A phone and a terminal ask the app for the way there. */
export interface Links<M> {
  /** `key` tells the links of one screen apart in a terminal, where each is a component. */
  readonly NavLink: (o: Options.NavLinkOptions & { readonly key: string }) => Piece<M>
  readonly DataList: (o: DataListOptions<M>, rows: ReadonlyArray<DataListRow<Content<M>>>) => Piece<M>
  readonly EmptyState: (o: EmptyStateOptions<M>) => Piece<M>
  readonly ErrorState: (o: ErrorStateOptions<M>) => Piece<M>
  readonly PageHeader: (o: PageHeaderOptions, actions?: Content<M>) => Piece<M>
  readonly Section: (o: SectionOptions, content: Content<M>) => Piece<M>
}

export interface ScreenLinks<M> extends Links<M> {
  readonly CourseCard: (o: CourseCardOptions) => Piece<M>
  readonly CourseRoster: (o: CourseRosterOptions) => Piece<M>
  /** A `MainButton` that goes somewhere. */
  readonly MainLink: (o: Options.NavLinkOptions) => Piece<M>
}

/** A view asks for one of these two when it has a link in it, so its surface knows what to ask of the app. */
export type LinkKit<M> = Kit<M> & Links<M>
export type ScreenLinkKit<M> = LinkKit<M> & ScreenKit<M> & ScreenLinks<M>

type Named<K> = Exclude<keyof K, "surface">
type Part<H> = (h: H, ...rest: ReadonlyArray<never>) => unknown

/** A surface's own parts, which each take its `h` first. `R` is what they ask of the app, such as the router a link needs. */
export type Parts<H, K, M, R = never> = {
  readonly [Name in Named<K>]: (
    h: H,
    ...rest: K[Name] extends (...rest: infer Rest) => unknown ? Rest : never
  ) => View.Input<M, R>
}

/** A surface's kit, holding its `h`. */
export const bind = <H, K extends Pick<Kit<M>, "surface">, L extends object, M, R>(
  surface: Kit<M>["surface"],
  h: H,
  parts: Parts<H, K, M> & Parts<H, L, M, R>
): K & L => {
  // SAFETY: `parts` has checked every name and what it takes, and a part that returns a builder returns its surface's own,
  // which has the `key` and `children` a view chains.
  const all = parts as unknown as Readonly<Record<string, Part<H>>>
  // SAFETY: the proxy answers for every name in `K` and `L`, each with its part bound to `h`.
  return new Proxy(all, {
    get: (_, name: string) =>
      name === "surface" ? surface : (...rest: ReadonlyArray<never>) => all[name]?.(h, ...rest)
  }) as unknown as K & L
}
