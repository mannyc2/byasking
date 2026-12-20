/**
 * Where a learner's data lives and what the tutor costs. The diagram is effect-diagram's, drawn by the session's own
 * `DiagramScene`, with its words a press away for anyone who'd rather read them.
 */
import { Grid, Heading, Stack, Text } from "@tutor/design-system/web"
import { DiagramScene } from "@tutor/ui/session-stage/web"
import type { Html } from "effect/ui/html"
import { ARCHITECTURE, OPEN_SOURCE, PLANS, type Plan, PLEDGES } from "./trust.logic.ts"

export interface TrustSectionOptions<M> {
  readonly outlineOpen: boolean
  readonly onToggleOutline: (open: boolean) => M
}

const plan = <M>(h: Html.H<M>, { body, includes, name, price }: Plan) =>
  Stack(h, { gap: 3 })
    .class("l-plan")
    .key(name)
    .children(
      Heading(h, 3).children(name),
      Text(h, { role: "label" }).children(price),
      Text(h, { tone: "quiet" }).children(body),
      h.ul.class("l-includes").children(includes.map((line) => h.li.key(line).children(Text(h).children(line))))
    )

export const TrustSection = <M>(h: Html.H<M>, o: TrustSectionOptions<M>) =>
  Stack(h, { gap: 12 }).children(
    Stack(h, { gap: 6 }).children(
      Heading(h, 2).children("Your learning stays yours"),
      DiagramScene(h, {
        key: "architecture",
        label: ARCHITECTURE.label,
        diagram: { _tag: "Ready", diagram: ARCHITECTURE },
        outlineOpen: o.outlineOpen,
        onToggleOutline: o.onToggleOutline
      }),
      Grid(
        h,
        { gap: 6, min: 240 },
        PLEDGES.map(({ body, title }) =>
          Stack(h, { gap: 2 })
            .key(title)
            .children(Heading(h, 3).children(title), Text(h, { tone: "quiet" }).children(body))
        )
      )
    ),
    Stack(h, { gap: 6 }).children(
      Heading(h, 2).children("Free to learn, and open to read"),
      Text(h, { role: "reading", tone: "quiet" }).children(
        `${OPEN_SOURCE} Teaching with your own agent is free, and stays free. What's for sale is our model, run for you.`
      ),
      Grid(
        h,
        { gap: 8, min: 280 },
        PLANS.map((one) => plan(h, one))
      )
    )
  )
