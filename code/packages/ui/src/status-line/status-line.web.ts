import { Icon, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { statusIcon, type StatusLineOptions } from "./status-line.logic.ts"

export const StatusLine = <M>(h: Html.H<M>, o: StatusLineOptions) =>
  h.div
    .class("c-status")
    .attr("role", o.silent === true ? undefined : (o.tone ?? "problem") === "problem" ? "alert" : "status")
    .children(Icon(h, { name: statusIcon(o) }), Text(h).children(o.words))
