import type { OpenTui } from "@effect/ui-opentui"
import type { Signal } from "@tutor/design-system/options"
import { Disclosure, Mark, Row, Stack, Text, Time } from "@tutor/design-system/tui"
import { listRow } from "../evidence-list/evidence-list.tui.ts"
import { ItemMenu } from "../item-menu/item-menu.tui.ts"
import { EmptyState } from "../page/page.tui.ts"
import { quoted } from "../why-panel/why-panel.logic.ts"
import {
  type Misconception,
  misconceptionMenu,
  MISCONCEPTIONS_EMPTY,
  misconceptionSignal,
  type MisconceptionsOptions,
  misconceptionsSummary,
  misconceptionStatus,
  SEEN_LABEL
} from "./misconceptions.logic.ts"

const marked = <M>(h: OpenTui.Tags<M>, mark: Signal | undefined, words: string) =>
  mark === undefined ? words : Mark(h, mark).children(words)

const Item = <M>(h: OpenTui.Tags<M>, o: MisconceptionsOptions<M>, item: Misconception) => {
  const signals = misconceptionSignal(item.status)
  return Stack(h).children(
    Text(h, { tone: item.status === "open" ? "default" : "quiet" }).children(marked(h, signals.text, item.text)),
    Row(h, { gap: 4, wrap: true }).children(
      Text(h).children(
        item.status === "resolved" && signals.status === undefined && "✓ ",
        marked(h, signals.status, misconceptionStatus(item.status))
      ),
      Row(h, { gap: 2 }).children(
        Text(h, { tone: "muted" }).children("Last seen"),
        Time(h, { at: item.lastSeen, now: o.now, tone: "muted" })
      )
    ),
    item.seen.length > 0 &&
      Disclosure(
        h,
        {
          key: `${o.key}:seen:${item.key}`,
          label: SEEN_LABEL,
          open: o.detailsOpen === item.key,
          onToggle: (open) => o.onDetails(item.key, open)
        },
        Stack(h, { gap: 3 }).children(
          item.seen.map(({ from, quote }) =>
            Stack(h)
              .key(quote)
              .children(Text(h, { role: "reading" }).children(quoted(quote)), Text(h, { tone: "muted" }).children(from))
          )
        )
      )
  )
}

/** Each idea the tutor noticed, struck through while it still comes up, with its menu and where it came up. */
export const Misconceptions = <M>(h: OpenTui.Tags<M>, o: MisconceptionsOptions<M>) =>
  o.items.length === 0
    ? EmptyState(h, MISCONCEPTIONS_EMPTY)
    : Stack(h, { gap: 4 }).children(
        Text(h, { tone: "quiet" }).children(misconceptionsSummary(o.items)),
        Stack(h)
          .attr("aria-label", o.label)
          .children(
            o.items.map((item) =>
              listRow(h)
                .key(item.key)
                .children(ItemMenu(h, misconceptionMenu(o, item), Item(h, o, item)))
            )
          )
      )
