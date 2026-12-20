import { NavLink, Row, row, Span } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { type AgentActivityOptions, activityWords, type LiveDotOptions, watchLabel } from "./agent-activity.logic.ts"

export const LiveDot = <M>(h: Html.H<M>, { connecting = false, words }: LiveDotOptions) =>
  row(h.span.class("c-live"), { gap: 2 })
    .attr("data-connecting", connecting ? "" : undefined)
    .children(
      h.span.class("c-live-dot").attr("aria-hidden", "true"),
      Span(h, { role: "small", tone: "quiet" }).children(words)
    )

export const AgentActivity = <M>(h: Html.H<M>, o: AgentActivityOptions) =>
  Row(h, { gap: 3, wrap: true }).children(
    LiveDot(h, { words: activityWords(o) }),
    NavLink(h, { label: "Watch", href: o.href }).attr("aria-label", watchLabel(o))
  )
