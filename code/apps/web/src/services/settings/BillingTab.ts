import type { MonthlyUsage, PlanSummary } from "@tutor/core/capabilities/billing"
import { NavLink, Notice, Pressable, Stack, Text, Time } from "@tutor/design-system/web"
import { Badge, Panel, Tile } from "@tutor/ui/web"
import { Effect, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { Html } from "effect/ui/html"
import { AppRoute } from "../../routes.ts"
import { GetPlan, GetUsage } from "@tutor/client/reads"
import { LeaveFor } from "../browser.ts"
import { BillingLive, OpenPortal, refusedWords, StartCheckout, WARN_PERCENT } from "./billingApi.ts"
import {
  count,
  dollars,
  filledPercent,
  isPaying,
  periodEndWords,
  planName,
  sourceNames,
  spendWords,
  standingOf,
  standingWords,
  statusWords,
  tokensOf
} from "./billingWords.ts"
import { Loaded } from "./common.ts"

const BillingMessage = UiSchema.TaggedEnum({
  PressedUpgrade: {},
  PressedManage: {},
  Leaving: { url: Schema.String },
  Refused: { words: Schema.String },
  PressedRetry: {}
})
type BillingMessage = typeof BillingMessage.Type
type H = Html.H<BillingMessage>
type Now = Parameters<typeof Time>[1]["now"]

const keyHref = AppRoute.Settings.href({ search: { tab: "connections" } })

const ReadAgain = Command.make("ReadBillingAgain", {}, () =>
  Effect.as(Effect.andThen(GetPlan.invalidate(), GetUsage.invalidate()), Component.noop)
)

/** The month's budget as a bar, with a notch where the learner is told and the cap at its end. */
const SpendMeter = (h: H, spend: PlanSummary["spend"]) => {
  const standing = standingOf(spend)
  return h.div
    .class("st-spend")
    .attrs({
      role: "meter",
      "aria-label": "This month's model budget",
      "aria-valuemin": "0",
      "aria-valuemax": "100",
      "aria-valuenow": String(filledPercent(spend)),
      "aria-valuetext": spendWords(spend),
      "data-standing": standing
    })
    .children(
      Text(h, { role: "heading", numeric: true }).children(spendWords(spend)),
      h.div
        .class("st-spend-track")
        .attr("aria-hidden", "true")
        .children(
          h.span.class("st-spend-fill").style({ width: `${filledPercent(spend)}%` }),
          h.span.class("st-spend-notch").style({ left: `${WARN_PERCENT}%` })
        ),
      h.div
        .class("st-spend-scale")
        .attr("aria-hidden", "true")
        .children(
          h.span.children(dollars(0)),
          h.span
            .class("st-spend-warn")
            .style({ left: `${WARN_PERCENT}%` })
            .children(`${WARN_PERCENT}%`),
          h.span.children(`Cap ${dollars(spend.capMicroCents)}`)
        )
    )
}

const Budget = (h: H, { period, spend }: PlanSummary, now: Now) => {
  const resets = ["It starts over on ", Time(h, { at: period.endsAt, now, form: "date", role: "small" }), "."]
  if (spend.byoActive) {
    return Stack(h, { gap: 3, align: "start" }).children(
      Text(h).children("Your own model key runs the tutor, so none of this month's budget is used."),
      NavLink(h, { label: "Your Anthropic key", href: keyHref, emphasis: "soft" })
    )
  }
  if (spend.capMicroCents === 0) {
    return Stack(h, { gap: 3, align: "start" }).children(
      Text(h).children("The free plan doesn't pay for the tutor's model. Add your own key, or move to Hosted Pro."),
      NavLink(h, { label: "Your Anthropic key", href: keyHref, emphasis: "soft" })
    )
  }
  const standing = standingOf(spend)
  return Stack(h, { gap: 3 }).children(
    SpendMeter(h, spend),
    Text(h, { role: "small", tone: "quiet" }).children(...resets),
    standing !== "fine" && Notice(h, standingWords[standing]),
    standing !== "fine" && NavLink(h, { label: "Use your own model key", href: keyHref, emphasis: "soft" })
  )
}

/** What spent this month's budget, by what the tutor was doing. */
const UsageTable = (h: H, { sources }: MonthlyUsage) =>
  h.table
    .class("st-usage")
    .children(
      h.caption.class("p-sr").children("This month's spend by what the tutor was doing"),
      h.thead.children(
        h.tr.children(
          h.th.attr("scope", "col").children("What it was doing"),
          h.th.attr("scope", "col").children("Calls"),
          h.th.attr("scope", "col").children("Tokens"),
          h.th.attr("scope", "col").children("Cost")
        )
      ),
      h.tbody.children(
        sources.map((row) =>
          h.tr
            .key(row.source)
            .children(
              h.th.attr("scope", "row").children(sourceNames[row.source]),
              h.td.children(count(row.calls)),
              h.td.children(count(tokensOf(row))),
              h.td.children(dollars(row.microCents))
            )
        )
      )
    )

/** The plan, what it does, and the one thing to do about it. */
const Plan = (h: H, plan: PlanSummary, now: Now, working: boolean) => {
  const paying = isPaying(plan)
  return Panel(
    h,
    { title: planName(plan.plan), detail: statusWords(plan) },
    paying && plan.currentPeriodEnd !== null
      ? Text(h).children(`${periodEndWords(plan)} `, Time(h, { at: plan.currentPeriodEnd, now, form: "date" }), ".")
      : undefined,
    {
      lead: Tile(h, { icon: "card" }),
      actions: Badge(h, paying ? { label: "Your plan", tone: "done" } : { label: "Current plan" }),
      ...(paying
        ? plan.manageable
          ? {
              foot: Pressable(h, {
                label: "Manage subscription",
                disabled: working,
                onPress: BillingMessage.PressedManage()
              })
            }
          : {}
        : {
            foot: Pressable(h, {
              label: "Upgrade to Hosted Pro",
              emphasis: "primary",
              disabled: working,
              onPress: BillingMessage.PressedUpgrade()
            })
          })
    }
  )
}

/** The plan, the month's spend against its budget, and Stripe's pages for paying and managing. */
export const BillingTab = Html.component({
  name: "BillingTab",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({ working: Schema.Boolean, error: Schema.NullOr(Schema.String) }),
  message: BillingMessage,
  queries: {
    plan: { query: GetPlan, args: () => ({}) },
    usage: { query: GetUsage, args: () => ({}) }
  }
})
  .make({
    init: () => ({ working: false, error: null }),
    update: {
      PressedUpgrade: ($) =>
        $.model.working
          ? $.model
          : $.evolve({ working: true, error: null }).run(
              StartCheckout.make().pipe(
                Command.match({
                  onSuccess: ({ url }) => BillingMessage.Leaving({ url }),
                  onFailure: ({ status }) => BillingMessage.Refused({ words: refusedWords(status, "checkout") })
                })
              )
            ),
      PressedManage: ($) =>
        $.model.working
          ? $.model
          : $.evolve({ working: true, error: null }).run(
              OpenPortal.make().pipe(
                Command.match({
                  onSuccess: ({ url }) => BillingMessage.Leaving({ url }),
                  onFailure: ({ status }) => BillingMessage.Refused({ words: refusedWords(status, "portal") })
                })
              )
            ),
      // The button stays off while the page goes: a second press would open a second checkout.
      Leaving: ($, { url }) => $.run(LeaveFor.make({ to: url })),
      Refused: ($, { words }) => $.evolve({ working: false, error: words }),
      PressedRetry: ($) => $.run(ReadAgain.make())
    },
    view: (h, model) => {
      const { plan, usage } = h.queries
      const { now } = h.props
      return Loaded(h, plan, { what: "your plan", tab: "billing", onRetry: BillingMessage.PressedRetry() }, (summary) =>
        Stack(h, { gap: 4 })
          .class("st-tab")
          .children(
            Plan(h, summary, now, model.working),
            model.error !== null && Text(h).attr("role", "alert").children(model.error),
            Panel(h, { title: "This month's model budget" }, Budget(h, summary, now)),
            AsyncResult.isSuccess(usage) &&
              !summary.spend.byoActive &&
              summary.spend.capMicroCents > 0 &&
              Panel(h, { title: "Where it went", flush: true }, UsageTable(h, usage.value))
          )
      )
    }
  })
  .pipe(Component.provide(BillingLive))
