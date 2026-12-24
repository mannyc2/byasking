import type { Native } from "@effect/ui-native"
import * as Primitives from "@tutor/design-system/native"
import { textStyle } from "@tutor/design-system/native/theme"
import type { Router } from "effect/ui"
import { AuthCard } from "../auth-card/auth-card.native.ts"
import { Avatar } from "../avatar/avatar.native.ts"
import { Badge } from "../badge/badge.native.ts"
import { BrandMark } from "../brand-mark/brand-mark.native.ts"
import { CheckList } from "../check-list/check-list.native.ts"
import { CourseCard } from "../course-card/course-card.native.ts"
import { CourseRoster } from "../course-roster/course-roster.native.ts"
import { ChoiceAnswer } from "../choice-answer/choice-answer.native.ts"
import { CodeBlock } from "../code-walk/code-walk.native.ts"
import { DataList } from "../data-list/data-list.native.ts"
import { Emblem } from "../emblem/emblem.native.ts"
import { ItemMenu } from "../item-menu/item-menu.native.ts"
import { LevelRing } from "../level-ring/level-ring.native.ts"
import { MissingEvidence } from "../level/level.native.ts"
import { Meta } from "../meta/meta.native.ts"
import { EmptyState, ErrorState, PageHeader, Section } from "../page/page.native.ts"
import { listRow, Panel, panelLook, rowsLook } from "../panel/panel.native.ts"
import { Passage } from "../passage/passage.native.ts"
import { PartsGraph } from "../stage/stage.native.ts"
import { phrases } from "../stage/words.native.ts"
import { Stats } from "../stat/stat.native.ts"
import { StatedGuess } from "../stated-guess/stated-guess.native.ts"
import { StatusLine } from "../status-line/status-line.native.ts"
import { Tile } from "../tile/tile.native.ts"
import { bind, type Look, type Piece, type ScreenKit, type ScreenLinkKit, type ScreenLinks } from "./kit.ts"

const { Announce, ChoiceGroup, grow, NavLink, Pressable, Row, Skeleton, Stack, Text } = Primitives

const lookStyle = ({ native, panel }: Look) => ({ ...(panel === undefined ? {} : panelLook(panel)), ...native })

/** The kit on a phone. */
export const nativeKit = <M>(h: Native.Tags<M>): ScreenLinkKit<M> =>
  bind<Native.Tags<M>, ScreenKit<M>, ScreenLinks<M>, M, Router.Router>("native", h, {
    ...Primitives,
    AuthCard,
    Avatar,
    Badge,
    BrandMark,
    CheckList,
    CourseCard,
    CourseRoster,
    ChoiceAnswer,
    CodeBlock,
    DataList,
    Emblem,
    EmptyState,
    ErrorState,
    ItemMenu,
    LevelRing,
    Meta,
    MissingEvidence,
    PageHeader,
    Panel,
    PartsGraph,
    Passage,
    phrases,
    Section,
    StatedGuess,
    Stats,
    StatusLine,
    Tile,
    SelectField: ChoiceGroup,
    look: (_, part, look) => part.props(lookStyle(look)),
    named: (_, part, role, label) => part.props({ role, ...(label !== undefined && { accessibilityLabel: label }) }),
    described: (_, part, words) => part.prop("accessibilityHint", words),
    loadingIn: (h, root, { height, key, label }) =>
      root.children(Announce(h, { key: `${key}:loading`, text: `Loading ${label}` }), Skeleton(h, { height })),
    hidden: (_, part) => part.prop("accessibilityElementsHidden", true),
    Block: (h, look) => h.view.style(lookStyle(look)),
    Region: (h, { gap }) => Stack(h, { gap }),
    Loading: (h, o) => h.view.children(Announce(h, { text: "Loading" }), Skeleton(h, o)),
    MainButton: (h, o) => Pressable(h, { size: "large", ...o }),
    Pair: (h, no, yes) =>
      Row(h, { gap: 3 }).children(grow(h.view).children(Pressable(h, no)), grow(h.view).children(Pressable(h, yes))),
    Quote: (h, { from, words }) =>
      Stack(h, { gap: 1 }).children(
        Text(h, { role: "reading" }).children(words),
        Text(h, { role: "small", tone: "muted" }).children(from)
      ),
    Rows: (h, { label }, rows) =>
      h.view
        .props({ role: "list", accessibilityLabel: label })
        .style(rowsLook)
        .children(
          rows.map(({ content, key }, i) =>
            listRow(h, i === 0)
              .key(key)
              .children(content)
          )
        ),
    Fit: (_, content) => content,
    Wrap: (_, _web, content) => content,
    Code: (h) => Text(h, { role: "small" }).style({ fontFamily: textStyle.code.fontFamily }),
    MainLink: (h, o) => NavLink(h, { size: "large", ...o })
  })

type Bound<M, A extends ReadonlyArray<unknown>, D> = (h: Native.Tags<M>, ...rest: A) => D

/** A view as the phone's component. One with a link in it asks for the app's router. */
export function onNative<A extends ReadonlyArray<unknown>, M, D>(
  view: (ui: ScreenKit<M>, ...rest: A) => D
): Bound<M, A, D>
export function onNative<A extends ReadonlyArray<unknown>, M>(
  view: (ui: ScreenLinkKit<M>, ...rest: A) => Piece<M>
): Bound<M, A, Piece<M, Router.Router>>
export function onNative<A extends ReadonlyArray<unknown>, M>(view: (ui: ScreenLinkKit<M>, ...rest: A) => unknown) {
  return (h: Native.Tags<M>, ...rest: A) => view(nativeKit(h), ...rest)
}
