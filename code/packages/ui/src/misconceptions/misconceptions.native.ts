import type { Native } from "@effect/ui-native"
import { Disclosure, Icon, Mark, Row, Stack, Text, Time } from "@tutor/design-system/native"
import type { Signal } from "@tutor/design-system/options"
import { color } from "@tutor/design-system/native/theme"
import { ItemMenu } from "../item-menu/item-menu.native.ts"
import { EmptyState } from "../page/page.native.ts"
import { quoted } from "../why-panel/why-panel.logic.ts"
import { listRow } from "../evidence-list/evidence-list.native.ts"
import {
  type Misconception,
  misconceptionMenu,
  type MisconceptionsOptions,
  misconceptionSignal,
  misconceptionStatus,
  misconceptionsSummary,
  MISCONCEPTIONS_EMPTY,
  SEEN_LABEL
} from "./misconceptions.logic.ts"

const marked = <M>(h: Native.Tags<M>, mark: Signal | undefined, words: string) =>
  mark === undefined ? words : Mark(h, mark).children(words)

const Item = <M>(h: Native.Tags<M>, o: MisconceptionsOptions<M>, item: Misconception) => {
  const signals = misconceptionSignal(item.status)
  return Stack(h, { gap: 2 }).children(
    Text(h, { tone: item.status === "open" ? "default" : "quiet" }).children(marked(h, signals.text, item.text)),
    Row(h, { gap: 4, wrap: true }).children(
      Row(h, { gap: 1 }).children(
        item.status === "resolved" && Icon(h, { name: "check", role: "small" }),
        Text(h, { role: "small" }).children(marked(h, signals.status, misconceptionStatus(item.status)))
      ),
      Row(h, { gap: 1 }).children(
        Text(h, { role: "small", tone: "muted" }).children("Last seen"),
        Time(h, { at: item.lastSeen, now: o.now, role: "small", tone: "muted" })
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
            Stack(h, { gap: 1 })
              .key(quote)
              .children(
                Text(h, { role: "reading" }).children(quoted(quote)),
                Text(h, { role: "small", tone: "muted" }).children(from)
              )
          )
        )
      )
  )
}

/** Each idea the tutor noticed, struck through while it still comes up, with its menu and where it came up. */
export const Misconceptions = <M>(h: Native.Tags<M>, o: MisconceptionsOptions<M>) =>
  o.items.length === 0
    ? EmptyState(h, MISCONCEPTIONS_EMPTY)
    : Stack(h, { gap: 4 }).children(
        Text(h, { tone: "quiet" }).children(misconceptionsSummary(o.items)),
        h.view
          .props({ role: "list", accessibilityLabel: o.label })
          .style({ borderBottomWidth: 1, borderBottomColor: color.line })
          .children(
            o.items.map((item) =>
              listRow(h)
                .key(item.key)
                .children(ItemMenu(h, misconceptionMenu(o, item), Item(h, o, item)))
            )
          )
      )
