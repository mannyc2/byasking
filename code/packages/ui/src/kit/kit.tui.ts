import type { OpenTui } from "@effect/ui-opentui"
import * as Primitives from "@tutor/design-system/tui"
import type { FollowLink } from "@tutor/design-system/tui"
import { badgeIcon } from "../badge/badge.logic.ts"
import { ChoiceAnswer } from "../choice-answer/choice-answer.tui.ts"
import { CodeBlock } from "../code-walk/code-walk.tui.ts"
import { DataList } from "../data-list/data-list.tui.ts"
import { ItemMenu } from "../item-menu/item-menu.tui.ts"
import { MissingEvidence } from "../level/level.tui.ts"
import { EmptyState, ErrorState, listRow, PageHeader, Section } from "../page/page.tui.ts"
import { Passage } from "../passage/passage.tui.ts"
import { PartsGraph } from "../stage/stage.tui.ts"
import { phrases } from "../stage/words.tui.ts"
import { StatedGuess } from "../stated-guess/stated-guess.tui.ts"
import { statusIcon } from "../status-line/status-line.logic.ts"
import { bind, type Kit, type LinkKit, type Links, type Piece } from "./kit.ts"

const { ChoiceGroup, Heading, Icon, Pressable, Row, Skeleton, Stack, Text } = Primitives

/** The kit in a terminal. */
export const tuiKit = <M>(h: OpenTui.Tags<M>): LinkKit<M> =>
  bind<OpenTui.Tags<M>, Kit<M>, Links<M>, M, FollowLink>("tui", h, {
    ...Primitives,
    ChoiceAnswer,
    CodeBlock,
    DataList,
    EmptyState,
    ErrorState,
    ItemMenu,
    MissingEvidence,
    PageHeader,
    PartsGraph,
    Passage,
    phrases,
    Section,
    StatedGuess,
    SelectField: ChoiceGroup,
    // A terminal's `Span` can only stand inside a `Text`, and a view's stands in a row.
    Span: Text,
    look: (_, part, { tui }) => (tui === undefined ? part : part.props({ ...tui })),
    named: (_, part, _role, label) => part.attr("aria-label", label),
    // A terminal reads nothing out, so a view says what changed only where it's seen.
    Announce: () => null,
    Avatar: () => null,
    Emblem: () => null,
    described: (_, part) => part,
    loadingIn: (h, root, { height, label }) =>
      root.children(Text(h, { tone: "muted" }).children(`Loading ${label}`), Skeleton(h, { height })),
    hidden: (_, part) => part,
    Badge: (h, { icon, label, tone = "neutral" }) => {
      const name = badgeIcon({ label, tone, ...(icon !== undefined && { icon }) })
      return Row(h, { gap: 2 }).children(
        name !== undefined && Icon(h, { name }),
        Text(h, { tone: tone === "neutral" ? "quiet" : "default", nowrap: true }).children(label)
      )
    },
    Block: (h, { tui }) => h.box.style({ ...tui }),
    Region: (h, { gap }) => Stack(h, { gap }),
    Loading: (h, o) => Skeleton(h, { lines: o.lines ?? 1 }),
    Panel: (_, _o, content) => content,
    Quote: (h, { from, words }) =>
      Stack(h).children(Text(h, { role: "reading" }).children(words), Text(h, { tone: "muted" }).children(from)),
    Rows: (h, { label }, rows) =>
      Stack(h)
        .attr("aria-label", label)
        .children(rows.map(({ content, key }) => listRow(h).key(key).children(content))),
    Fit: (h, content) => Row(h).children(content),
    Wrap: (_, _web, content) => content,
    AuthCard: (h, { lead, title }, content) =>
      Stack(h, { gap: 4 }).children(
        Stack(h).children(
          Heading(h, 1).children(title),
          lead !== undefined && Text(h, { tone: "quiet" }).children(lead)
        ),
        content
      ),
    CheckList: (h, { items }) => Stack(h).children(items.map((item, i) => Text(h).key(`${i}:${item}`).children(item))),
    MainButton: Pressable,
    Pair: (h, no, yes) => Stack(h).children(Pressable(h, yes), Pressable(h, no)),
    StatusLine: (h, o) =>
      Row(h, { gap: 2, align: "start" }).children(Icon(h, { name: statusIcon(o) }), Text(h).children(o.words))
  })

type Bound<M, A extends ReadonlyArray<unknown>, D> = (h: OpenTui.Tags<M>, ...rest: A) => D

/** A view as the terminal's component. One with a link in it asks the app how to follow it. */
export function onTui<A extends ReadonlyArray<unknown>, M, D>(view: (ui: Kit<M>, ...rest: A) => D): Bound<M, A, D>
export function onTui<A extends ReadonlyArray<unknown>, M>(
  view: (ui: LinkKit<M>, ...rest: A) => Piece<M>
): Bound<M, A, Piece<M, FollowLink>>
export function onTui<A extends ReadonlyArray<unknown>, M>(view: (ui: LinkKit<M>, ...rest: A) => unknown) {
  return (h: OpenTui.Tags<M>, ...rest: A) => view(tuiKit(h), ...rest)
}
