import { Icon, NavLink, Peek, Row, Span, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { citation, type CitationOptions, NOT_SHARED } from "./citation.logic.ts"

export const Citation = <M>(h: Html.H<M>, o: CitationOptions<M>) =>
  Peek(
    h,
    citation(o),
    o.passage === undefined
      ? Row(h, { gap: 2, align: "start" }).children(
          Icon(h, { name: "lock" }),
          Text(h, { tone: "quiet" }).children(NOT_SHARED)
        )
      : Stack(h, { gap: 3, align: "start" }).children(
          Text(h, { role: "reading" }).children(o.passage),
          o.reader !== undefined && Span(h, { role: "body" }).children(NavLink(h, o.reader))
        )
  )
