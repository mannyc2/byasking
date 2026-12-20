import type { Native } from "@effect/ui-native"
import { Announce, Divider, Sheet, Skeleton, Stack, Text } from "@tutor/design-system/native"
import { ErrorState } from "../page/page.native.ts"
import { Provenance } from "../provenance/provenance.native.ts"
import {
  EVIDENCE_TITLE,
  quoted,
  type WhyContent,
  whyFailed,
  type WhyPanelOptions,
  whySheet
} from "./why-panel.logic.ts"

const body = <M>(h: Native.Tags<M>, content: WhyContent<M>) => {
  switch (content._tag) {
    case "Loading":
      return h.view.children(Announce(h, { text: "Loading" }), Skeleton(h, { role: "reading", lines: 3 }))
    case "Failed":
      return ErrorState(h, whyFailed(content.onRetry))
    case "Ready":
      return Stack(h, { gap: 5 }).children(
        Text(h, { role: "reading" }).children(content.claim),
        content.evidence.length > 0 &&
          Stack(h, { gap: 3 }).children(
            Text(h, { role: "label" }).children(EVIDENCE_TITLE),
            content.evidence.map(({ from, quote }, i) =>
              Stack(h, { gap: 1 })
                .key(`${i}:${quote}`)
                .children(
                  Text(h, { role: "reading" }).children(quoted(quote)),
                  Text(h, { role: "small", tone: "muted" }).children(from)
                )
            )
          ),
        Divider(h),
        Provenance(h, content.made)
      )
  }
}

export const WhyPanel = <M>(h: Native.Tags<M>, o: WhyPanelOptions<M>) => Sheet(h, whySheet(o), body(h, o.content))
