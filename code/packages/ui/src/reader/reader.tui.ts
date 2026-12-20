import type { OpenTui } from "@effect/ui-opentui"
import {
  Disclosure,
  Facts,
  Heading,
  LinkBox,
  NavLink,
  Row,
  Skeleton,
  Stack,
  Text,
  TextField
} from "@tutor/design-system/tui"
import { Passage } from "../passage/passage.tui.ts"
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

/** The jump field, the contents folded away when there are parts to choose from, and the text. The screen scrolls it, and starts on the unit asked for. */
export const Reader = <M>(h: OpenTui.Tags<M>, o: ReaderOptions<M>) => {
  const at = readerAt(o.state)
  const empty = noNotesWords(o)
  const head = Stack(h, { gap: 3 }).children(
    Heading(h, o.layout === "full" ? 1 : 2).children(o.title),
    o.details !== undefined && Facts(h, { layout: "columns" }, sourceFacts(o.details))
  )
  const reader = Stack(h, { gap: 4 }).key(o.key)
  if (ReaderState.is("Loading")(o.state)) return reader.children(head, Skeleton(h, { lines: 8 }))
  const { earlier, units } = openedAt(o)
  const contents = contentsOf(o)
  return reader.children(
    head,
    TextField(h, jumpField(o)),
    contents.length > 1 &&
      Disclosure(
        h,
        { key: `${o.key}:contents`, label: "Contents", ...o.contents },
        Stack(h).children(
          contents.map(({ current, href, label, range }) =>
            LinkBox(
              h,
              { label, href },
              Row(h, { gap: 4, align: "start", justify: "between" }).children(
                Text(h, current ? { role: "label" } : {}).children(label),
                Text(h, { tone: "muted", nowrap: true }).children(range)
              )
            )
          )
        )
      ),
    empty !== undefined && Text(h, { tone: "muted" }).children(empty),
    earlier !== undefined && NavLink(h, { label: "Earlier in the text", href: earlier, icon: "back" }),
    Passage(h, { ...o.text, units, key: `${o.key}:text`, source: o.title, extent: "full", at })
  )
}
