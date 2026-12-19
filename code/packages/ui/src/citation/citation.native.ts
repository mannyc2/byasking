import type { Native } from "@effect/ui-native"
import { Icon, NavLink, Peek, Row, Stack, Text } from "@tutor/design-system/native"
import { citation, type CitationOptions, NOT_SHARED } from "./citation.logic.ts"

/** iOS can't put a chip inside a sentence, so it goes on a line under the words it backs. */
export const Citation = <M>(h: Native.Tags<M>, o: CitationOptions<M>) =>
  Peek(
    h,
    citation(o),
    o.passage === undefined
      ? Row(h, { gap: 2, align: "start" }).children(
          Icon(h, { name: "lock" }),
          Text(h, { tone: "quiet" }).style({ flexShrink: 1 }).children(NOT_SHARED)
        )
      : Stack(h, { gap: 3 }).children(
          Text(h, { role: "reading" }).children(o.passage),
          o.reader !== undefined && NavLink(h, o.reader)
        )
  )
