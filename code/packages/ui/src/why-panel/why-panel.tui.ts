import type { OpenTui } from "@effect/ui-opentui"
import { Divider, Sheet, Skeleton, Stack, Text } from "@tutor/design-system/tui"
import { ErrorState } from "../page/page.tui.ts"
import { Provenance } from "../provenance/provenance.tui.ts"
import {
  EVIDENCE_TITLE,
  quoted,
  type WhyContent,
  whyFailed,
  type WhyPanelOptions,
  whySheet
} from "./why-panel.logic.ts"

const body = <M>(h: OpenTui.Tags<M>, content: WhyContent<M>) => {
  switch (content._tag) {
    case "Loading":
      return Skeleton(h, { lines: 3 })
    case "Failed":
      return ErrorState(h, whyFailed(content.onRetry))
    case "Ready":
      return Stack(h, { gap: 3 }).children(
        Text(h, { role: "reading" }).children(content.claim),
        content.evidence.length > 0 &&
          Stack(h, { gap: 3 }).children(
            Text(h, { role: "label" }).children(EVIDENCE_TITLE),
            content.evidence.map(({ from, quote }, i) =>
              Stack(h)
                .key(`${i}:${quote}`)
                .children(
                  Text(h, { role: "reading" }).children(quoted(quote)),
                  Text(h, { tone: "muted" }).children(from)
                )
            )
          ),
        Divider(h),
        Provenance(h, content.made)
      )
  }
}

export const WhyPanel = <M>(h: OpenTui.Tags<M>, o: WhyPanelOptions<M>) => Sheet(h, whySheet(o), body(h, o.content))
