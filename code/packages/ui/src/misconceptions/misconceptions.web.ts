import { Disclosure, Icon, Mark, Row, Span, Stack, stack, Text, Time } from "@tutor/design-system/web"
import type { Signal } from "@tutor/design-system/options"
import type { Html } from "effect/ui/html"
import { ItemMenu } from "../item-menu/item-menu.web.ts"
import { EmptyState } from "../page/page.web.ts"
import { quoted } from "../why-panel/why-panel.logic.ts"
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

const marked = <M>(h: Html.H<M>, mark: Signal | undefined, words: string) =>
  mark === undefined ? words : Mark(h, mark).children(words)

const Item = <M>(h: Html.H<M>, o: MisconceptionsOptions<M>, item: Misconception) => {
  const signals = misconceptionSignal(item.status)
  return Stack(h, { gap: 2 })
    .class("c-misconception")
    .children(
      Text(h, { tone: item.status === "open" ? "default" : "quiet" }).children(marked(h, signals.text, item.text)),
      Row(h, { gap: 4, wrap: true, align: "baseline" }).children(
        Row(h, { gap: 1 }).children(
          item.status === "resolved" && Icon(h, { name: "check", role: "small" }),
          Span(h, { role: "small" }).children(marked(h, signals.status, misconceptionStatus(item.status)))
        ),
        Row(h, { gap: 1, align: "baseline" }).children(
          Span(h, { role: "small", tone: "muted" }).children("Last seen"),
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
              stack(h.figure.class("c-misconception-quote"), { gap: 1 })
                .key(quote)
                .children(
                  h.blockquote.children(Text(h, { role: "reading" }).children(quoted(quote))),
                  h.figcaption.children(Text(h, { role: "small", tone: "muted" }).children(from))
                )
            )
          )
        )
    )
}

/** Each idea the tutor noticed, struck through while it still comes up, with its menu and where it came up. */
export const Misconceptions = <M>(h: Html.H<M>, o: MisconceptionsOptions<M>) =>
  o.items.length === 0
    ? EmptyState(h, MISCONCEPTIONS_EMPTY)
    : Stack(h, { gap: 4 }).children(
        Text(h, { tone: "quiet" }).children(misconceptionsSummary(o.items)),
        h.ul
          .class("c-misconceptions")
          .attr("aria-label", o.label)
          .children(
            o.items.map((item) =>
              h.li.key(item.key).children(ItemMenu(h, misconceptionMenu(o, item), Item(h, o, item)))
            )
          )
      )
