import * as Primitives from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { AuthCard } from "../auth-card/auth-card.web.ts"
import { Avatar } from "../avatar/avatar.web.ts"
import { Badge } from "../badge/badge.web.ts"
import { BrandMark } from "../brand-mark/brand-mark.web.ts"
import { CheckList } from "../check-list/check-list.web.ts"
import { CourseCard } from "../course-card/course-card.web.ts"
import { CourseRoster } from "../course-roster/course-roster.web.ts"
import { ChoiceAnswer } from "../choice-answer/choice-answer.web.ts"
import { CodeBlock } from "../code-walk/code-walk.web.ts"
import { DataList } from "../data-list/data-list.web.ts"
import { Emblem } from "../emblem/emblem.web.ts"
import { ItemMenu } from "../item-menu/item-menu.web.ts"
import { LevelRing } from "../level-ring/level-ring.web.ts"
import { MissingEvidence } from "../level/level.web.ts"
import { Meta } from "../meta/meta.web.ts"
import { EmptyState, ErrorState, PageHeader, Section } from "../page/page.web.ts"
import { Panel } from "../panel/panel.web.ts"
import { Passage } from "../passage/passage.web.ts"
import { PartsGraph } from "../stage/stage.web.ts"
import { phrases } from "../stage/words.web.ts"
import { Stats } from "../stat/stat.web.ts"
import { StatedGuess } from "../stated-guess/stated-guess.web.ts"
import { StatusLine } from "../status-line/status-line.web.ts"
import { Tile } from "../tile/tile.web.ts"
import { bind, type Look, type ScreenKit, type ScreenLinkKit, type ScreenLinks } from "./kit.ts"

const { decorator, NavLink, Pressable, Row, ScreenReaderOnly, Skeleton, stack, Text } = Primitives

const dressed = decorator<Look>((part, { attrs = {}, web } = {}) => part.class(web).attrs(attrs))

/** The kit in a browser. */
export const webKit = <M>(h: Html.H<M>): ScreenLinkKit<M> =>
  bind<Html.H<M>, ScreenKit<M>, ScreenLinks<M>, M, never>("web", h, {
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
    // SAFETY: every part of this kit is one of `h`'s elements.
    look: (_, part, look) => dressed(part as Html.VoidElement<M>, look),
    named: (_, part, role, label) => part.attr("role", role).attr("aria-label", label),
    described: (_, part, words) => part.attr("aria-description", words),
    loadingIn: (h, root, { height, label }) =>
      root.attr("role", "status").children(ScreenReaderOnly(h).children(`Loading ${label}`), Skeleton(h, { height })),
    hidden: (_, part) => part.attr("aria-hidden", "true"),
    Block: (h, look) => dressed(h.div, look),
    Region: (h, { gap, label }) => stack(h.section, { gap }).attr("aria-label", label),
    Loading: (h, o) => h.div.attr("role", "status").children(ScreenReaderOnly(h).children("Loading"), Skeleton(h, o)),
    MainButton: (h, o) => Pressable(h, o).class("c-auth-submit"),
    Pair: (h, no, yes) => h.div.class("c-auth-pair").children(Pressable(h, no), Pressable(h, yes)),
    Quote: (h, { from, kind, words }) =>
      stack(h.figure.class(kind), { gap: 1 }).children(
        h.blockquote.children(Text(h, { role: "reading" }).children(words)),
        h.figcaption.children(Text(h, { role: "small", tone: "muted" }).children(from))
      ),
    Rows: (h, { kind, label }, rows) =>
      h.ul
        .class("c-panel c-rows", kind)
        .attr("aria-label", label)
        .children(rows.map(({ content, key, look }) => dressed(h.li, look).key(key).children(content))),
    Fit: (h, content) => Row(h).children(content),
    Wrap: (h, web, content) => h.div.class(web).children(content),
    Code: (h) => h.code.class("c-email-address"),
    MainLink: (h, o) => NavLink(h, o).class("c-auth-submit")
  })

/** A view as the web's component. */
export const onWeb =
  <A extends ReadonlyArray<unknown>, M, D>(view: (ui: ScreenLinkKit<M>, ...rest: A) => D) =>
  (h: Html.H<M>, ...rest: A): D =>
    view(webKit(h), ...rest)
