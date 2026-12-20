import { Divider, ScreenReaderOnly, Sheet, Skeleton, Stack, stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { ErrorState } from "../page/page.web.ts"
import { Provenance } from "../provenance/provenance.web.ts"
import {
  EVIDENCE_TITLE,
  quoted,
  type WhyContent,
  whyFailed,
  type WhyPanelOptions,
  whySheet
} from "./why-panel.logic.ts"

const body = <M>(h: Html.H<M>, content: WhyContent<M>) => {
  switch (content._tag) {
    case "Loading":
      return h.div
        .attr("role", "status")
        .children(ScreenReaderOnly(h).children("Loading"), Skeleton(h, { role: "reading", lines: 3 }))
    case "Failed":
      return ErrorState(h, whyFailed(content.onRetry))
    case "Ready":
      return Stack(h, { gap: 5 }).children(
        Text(h, { role: "reading" }).children(content.claim),
        content.evidence.length > 0 &&
          Stack(h, { gap: 3 }).children(
            Text(h, { role: "label" }).children(EVIDENCE_TITLE),
            content.evidence.map(({ from, quote }, i) =>
              stack(h.figure.class("c-quote"), { gap: 1 })
                .key(`${i}:${quote}`)
                .children(
                  h.blockquote.children(Text(h, { role: "reading" }).children(quoted(quote))),
                  h.figcaption.children(Text(h, { role: "small", tone: "muted" }).children(from))
                )
            )
          ),
        Divider(h),
        Provenance(h, content.made)
      )
  }
}

export const WhyPanel = <M>(h: Html.H<M>, o: WhyPanelOptions<M>) => Sheet(h, whySheet(o), body(h, o.content))
