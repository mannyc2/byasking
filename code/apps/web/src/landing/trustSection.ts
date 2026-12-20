/**
 * Where a learner's data lives and what the tutor costs. The diagram is effect-diagram's, drawn by the session's own
 * `DiagramScene`, with its words a press away for anyone who'd rather read them. Under it, where a new store is kept
 * can be picked before signing in, and the two plans sit side by side.
 */
import { ChoiceGroup, Heading, NavLink, Span, Stack, Text } from "@tutor/design-system/web"
import { DiagramScene } from "@tutor/ui/session-stage/web"
import type { Html } from "effect/ui/html"
import type { Jurisdiction } from "../routes.ts"
import { Glyph, type GlyphName } from "./glyphs.ts"
import { ARCHITECTURE, OPEN_SOURCE, PLANS, type Plan, PLEDGES } from "./trust.logic.ts"

/** A plan's one action: a link, and whether it leaves the app for sign-in. */
export interface PlanAction {
  readonly label: string
  readonly href: string
  readonly external: boolean
}

export interface TrustSectionOptions<M> {
  readonly outlineOpen: boolean
  readonly onToggleOutline: (open: boolean) => M
  readonly signedIn: boolean
  readonly jurisdiction: Jurisdiction
  readonly onPickJurisdiction: (jurisdiction: Jurisdiction) => M
  /** Sign-in, asking for a store where the visitor picked. */
  readonly signInHref: string
  /** Each plan's action, by its name. */
  readonly planActions: Readonly<Record<string, PlanAction>>
}

/** Each pledge's drawing, in the order PLEDGES has them. */
const PLEDGE_GLYPHS: ReadonlyArray<GlyphName> = ["vault", "globe", "counts", "export"]

const RESIDENCY: ReadonlyArray<{ readonly value: Jurisdiction; readonly label: string; readonly detail: string }> = [
  { value: "g", label: "Global", detail: "Your store is made wherever is nearest to you." },
  { value: "e", label: "EU", detail: "Sign-in asks for your store in Cloudflare's EU jurisdiction." }
]

const link = <M>(h: Html.H<M>, { external, href, label }: PlanAction) =>
  NavLink(h, { label, href, emphasis: "plain" }).attr("rel", external ? "external" : undefined)

/** Where a new store is kept: picked before signing in, since a store stays where it's made. */
const Residency = <M>(h: Html.H<M>, o: TrustSectionOptions<M>) =>
  h.div.class("l-residency").children(
    Stack(h, { gap: 1 }).children(
      Heading(h, 3).children("Pick where your store lives"),
      Text(h, { role: "small", tone: "quiet" }).children(
        RESIDENCY.find(({ value }) => value === o.jurisdiction)?.detail ?? ""
      )
    ),
    ChoiceGroup(h, {
      key: "residency",
      label: "Where your store is kept",
      hideLabel: true,
      layout: "segmented",
      value: o.jurisdiction,
      choices: RESIDENCY.map(({ label, value }) => ({ value, label })),
      onPick: o.onPickJurisdiction
    }),
    link(h, { label: "Make your store", href: o.signInHref, external: true })
  )

const PlanCard = <M>(h: Html.H<M>, { body, includes, name, price }: Plan, action: PlanAction | undefined) =>
  h.article
    .class("l-plan")
    .key(name)
    .attrs({ "data-plan": name.toLowerCase(), "aria-labelledby": `plan-${name.toLowerCase()}` })
    .children(
      Stack(h, { gap: 1 }).children(
        Heading(h, 3).attr("id", `plan-${name.toLowerCase()}`).children(name),
        Span(h, { role: "label" }).class("l-plan-price").children(price)
      ),
      Text(h, { tone: "quiet" }).children(body),
      h.ul
        .class("l-includes")
        .children(includes.map((line) => h.li.key(line).children(Glyph(h, "check"), Text(h).children(line)))),
      action !== undefined && h.div.class("l-plan-action").children(link(h, action))
    )

export const TrustSection = <M>(h: Html.H<M>, o: TrustSectionOptions<M>) =>
  Stack(h, { gap: 16 }).children(
    Stack(h, { gap: 8 }).children(
      Stack(h, { gap: 3 })
        .class("l-section-head")
        .children(
          Heading(h, 2).children("Your learning stays yours"),
          Text(h, { role: "reading", tone: "quiet" }).children(
            "Each learner has a store of their own, and every request reaches it through a token that names it."
          )
        ),
      h.div.class("l-diagram-frame").children(
        DiagramScene(h, {
          key: "architecture",
          label: ARCHITECTURE.label,
          diagram: { _tag: "Ready", diagram: ARCHITECTURE },
          outlineOpen: o.outlineOpen,
          onToggleOutline: o.onToggleOutline
        })
      ),
      h.ul.class("l-pledges").children(
        PLEDGES.map(({ body, title }, i) =>
          h.li
            .key(title)
            .class("l-pledge")
            .children(
              h.span.class("l-pledge-icon").children(Glyph(h, PLEDGE_GLYPHS[i] ?? "vault")),
              Heading(h, 3).children(title),
              Text(h, { tone: "quiet" }).children(body)
            )
        )
      ),
      !o.signedIn && Residency(h, o)
    ),
    Stack(h, { gap: 8 })
      .attrs({ id: "pricing" })
      .class("l-pricing")
      .children(
        Stack(h, { gap: 3 })
          .class("l-section-head")
          .children(
            Heading(h, 2).children("Free to learn, and open to read"),
            Text(h, { role: "reading", tone: "quiet" }).children(
              `${OPEN_SOURCE} Teaching with your own agent is free, and stays free. What's for sale is our model, run for you.`
            )
          ),
        h.div.class("l-plans").children(PLANS.map((one) => PlanCard(h, one, o.planActions[one.name])))
      )
  )
