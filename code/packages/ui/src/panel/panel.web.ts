import { Heading, Span } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { hasHead, type PanelOptions, type PanelSlots } from "./panel.logic.ts"

export const Panel = <M>(
  h: Html.H<M>,
  o: PanelOptions,
  content: View.Input<M> | undefined,
  slots: PanelSlots<View.Input<M>> = {}
) =>
  h.section
    .class("c-panel")
    .attrs({
      "aria-label": o.title ?? o.label,
      "data-tone": o.tone ?? "raised",
      "data-flush": o.flush === true ? "" : undefined
    })
    .children(
      hasHead(o, slots) &&
        h.div
          .class("c-panel-head")
          .children(
            slots.lead,
            h.div
              .class("c-panel-words")
              .children(
                o.title !== undefined && Heading(h, o.level ?? 2, { role: "subheading" }).children(o.title),
                o.detail !== undefined && Span(h, { role: "small", tone: "quiet" }).children(o.detail)
              ),
            slots.actions !== undefined && h.div.class("c-panel-actions").children(slots.actions)
          ),
      content !== undefined && h.div.class("c-panel-body").children(content),
      slots.foot !== undefined && h.div.class("c-panel-foot").children(slots.foot)
    )
