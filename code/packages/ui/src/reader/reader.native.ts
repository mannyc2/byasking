import type { Native } from "@effect/ui-native"
import { Link as KitLink } from "@effect/ui-native/kit/Link"
import {
  Announce,
  Disclosure,
  Facts,
  Heading,
  NavLink,
  Scroll,
  Skeleton,
  Stack,
  Text,
  TextField
} from "@tutor/design-system/native"
import { pressedStyle } from "@tutor/design-system/native/theme"
import { layout, space } from "@tutor/design-system/tokens"
import { Passage } from "../passage/passage.native.ts"
import { sourceFacts } from "../source-list/source-list.logic.ts"
import {
  contentsOf,
  jumpField,
  noNotesWords,
  openedAt,
  readerAt,
  type ReaderOptions,
  ReaderState
} from "./reader.logic.ts"

/** A phone has no room for a column of contents, so both layouts keep them folded away above the text. */
export const Reader = <M>(h: Native.Tags<M>, o: ReaderOptions<M>) => {
  const full = o.layout === "full"
  const at = readerAt(o.state)
  const empty = noNotesWords(o)
  const head = Stack(h, { gap: 3 }).children(
    Heading(h, full ? 1 : 2, { role: full ? "title" : "subheading" }).children(o.title),
    o.details !== undefined && Facts(h, { layout: "columns" }, sourceFacts(o.details))
  )
  const reader = Stack(h, { gap: 5 }).key(o.key).style({ flexShrink: 1 })
  if (ReaderState.is("Loading")(o.state)) {
    return reader.children(head, Announce(h, { text: "Loading" }), Skeleton(h, { role: "reading", lines: 8 }))
  }
  const { earlier, units } = openedAt(o)
  return reader.children(
    head,
    Stack(h, { gap: 2 }).children(
      TextField(h, jumpField(o)),
      Disclosure(
        h,
        { key: `${o.key}:contents`, label: "Contents", ...o.contents },
        h.view.props({ role: "list", accessibilityLabel: "Contents" }).children(
          contentsOf(o).map(({ current, href, label, range }) =>
            KitLink(h, { href, props: { pressedStyle } })
              .key(href)
              .props({
                accessible: true,
                accessibilityLabel: `${label}, ${range}`,
                accessibilityState: { selected: current }
              })
              .style({
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: space[4],
                minHeight: layout.touchTarget
              })
              .children(
                Text(h)
                  .style(current ? { fontWeight: "600" } : {})
                  .children(label),
                Text(h, { role: "small", tone: "muted", numeric: true, nowrap: true }).children(range)
              )
          )
        )
      )
    ),
    Scroll(h, { label: `The text of ${o.title}` }).children(
      Stack(h, { gap: 3 }).children(
        empty !== undefined && Text(h, { role: "small", tone: "muted" }).children(empty),
        earlier !== undefined && NavLink(h, { label: "Earlier in the text", href: earlier, icon: "back" }),
        Passage(h, { ...o.text, units, key: `${o.key}:text`, source: o.title, extent: "full", at })
      )
    ),
    Announce(h, { text: at === undefined ? "" : `At ${at}` })
  )
}
