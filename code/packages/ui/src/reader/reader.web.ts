import {
  Announce,
  Disclosure,
  Heading,
  NavLink,
  ScreenReaderOnly,
  Scroll,
  Skeleton,
  Span,
  Stack,
  Text,
  TextField
} from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Meta } from "../meta/meta.web.ts"
import { Passage } from "../passage/passage.web.ts"
import { sourceMeta } from "../source-list/source-list.logic.ts"
import { contentsOf, jumpField, noNotesWords, readerAt, type ReaderOptions, ReaderState } from "./reader.logic.ts"

const Contents = <M>(h: Html.H<M>, o: ReaderOptions<M>) =>
  h.nav
    .class("c-reader-contents")
    .attr("aria-label", "Contents")
    .children(
      h.ul.children(
        contentsOf(o).map(({ current, href, label, range }) =>
          h.li
            .key(href)
            .children(
              NavLink(h, { label, href, current }),
              Span(h, { role: "small", numeric: true, nowrap: true }).children(range)
            )
        )
      )
    )

export const Reader = <M>(h: Html.H<M>, o: ReaderOptions<M>) => {
  const full = o.layout === "full"
  const at = readerAt(o.state)
  const empty = noNotesWords(o)
  const head = Stack(h, { gap: 3 })
    .class("c-reader-head")
    .children(
      Heading(h, full ? 1 : 2, { role: full ? "title" : "subheading" }).children(o.title),
      o.details !== undefined && Meta(h, sourceMeta(o.details))
    )
  const reader = h.section.class("c-reader").key(o.key).attrs({ "aria-label": o.title, "data-layout": o.layout })
  if (ReaderState.is("Loading")(o.state)) {
    return reader.children(
      head,
      h.div
        .class("c-panel c-reader-text")
        .attr("role", "status")
        .children(ScreenReaderOnly(h).children("Loading"), Skeleton(h, { role: "reading", lines: 8 }))
    )
  }
  const text = Stack(h, { gap: 4 }).children(
    empty !== undefined && Text(h, { role: "small", tone: "muted" }).children(empty),
    Passage(h, { ...o.text, key: `${o.key}:text`, source: o.title, extent: "full", at })
  )
  return reader.children(
    head,
    Stack(h, { gap: 4 })
      .class("c-reader-side")
      .children(
        TextField(h, jumpField(o)),
        full
          ? Contents(h, o)
          : Disclosure(h, { key: `${o.key}:contents`, label: "Contents", ...o.contents }, Contents(h, o))
      ),
    full
      ? h.div.class("c-panel c-reader-text").children(text)
      : Scroll(h, { label: `The text of ${o.title}` })
          .class("c-reader-text")
          .children(text),
    Announce(h, { text: at === undefined ? "" : `At ${at}` })
  )
}
