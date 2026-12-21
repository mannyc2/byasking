/**
 * The learner's plan and this month's spend, with what spent it and whether their own key runs the tutor. Billing is
 * managed on the web, which Safari opens: the phone never takes a payment.
 */
import { Native } from "@effect/ui-native"
import { Linking } from "@effect/ui-native/kit"
import { Facts, Meter, Notice, Pressable, Stack, Text } from "@tutor/design-system/native"
import { type DateTime, Effect, Result, Schema } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Command, Component, UiSchema } from "effect/ui"
import { BillingLive, GetPlan, GetUsage, type MonthlyUsage, type PlanSummary } from "../../services/billing.ts"
import { Loaded } from "./common.ts"
import {
  BILLING_ADDRESS,
  budgetWarning,
  NO_BILLING,
  NOT_OPENED,
  periodEnd,
  planName,
  runsOn,
  spendOf,
  spentOn,
  standing,
  startsOver
} from "./planWords.ts"

const PlanMessage = UiSchema.TaggedEnum({
  PressedManage: {},
  Opened: { opened: Schema.Boolean },
  PressedRetry: {}
})
type PlanMessage = typeof PlanMessage.Type

const ReadAgain = Command.make("ReadPlanAgain", {}, () =>
  Effect.as(Effect.all([GetPlan.invalidate(), GetUsage.invalidate()]), Component.noop)
)

const open = () =>
  Linking.Open.make({ url: BILLING_ADDRESS }).pipe(
    Command.map((opened) => PlanMessage.Opened({ opened: Result.isSuccess(opened) }))
  )

const Manage = (h: Native.Tags<PlanMessage>, failed: boolean) =>
  Stack(h, { gap: 2 }).children(
    Pressable(h, { label: "Manage billing on the web", onPress: PlanMessage.PressedManage() }),
    failed && Text(h, { tone: "quiet" }).prop("role", "alert").children(NOT_OPENED)
  )

const Plan = (h: Native.Tags<PlanMessage>, plan: PlanSummary, usage: MonthlyUsage | null, now: DateTime.Zoned) => {
  const ends = periodEnd(plan, now)
  const spend = spendOf(plan)
  const warning = budgetWarning(plan)
  const spent = usage === null || plan.spend.byoActive ? [] : spentOn(usage)
  return Stack(h, { gap: 4 }).children(
    Facts(h, { layout: "rows" }, [
      { label: "Plan", value: planName(plan) },
      { label: "Status", value: standing(plan) },
      ...(ends === null ? [] : [ends]),
      { label: "Runs on", value: runsOn(plan) }
    ]),
    spend._tag === "Budget"
      ? Meter(h, { label: "This month's budget", value: spend.used, max: spend.cap, words: spend.words, size: "full" })
      : Text(h, { tone: "quiet" }).children(spend.words),
    warning !== null && Notice(h, { text: warning }),
    spend._tag === "Budget" && Text(h, { role: "small", tone: "muted" }).children(startsOver(plan, now)),
    spent.length > 0 &&
      Stack(h, { gap: 2 }).children(
        Text(h, { role: "small", tone: "muted" }).children("Spent this month on"),
        Facts(h, { layout: "rows" }, spent)
      )
  )
}

export const PlanSection = Native.component({
  name: "PlanSection",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({ failed: Schema.Boolean }),
  message: PlanMessage,
  queries: {
    plan: { query: GetPlan, args: () => ({}) },
    usage: { query: GetUsage, args: () => ({}) }
  }
})
  .make({
    init: () => ({ failed: false }),
    update: {
      PressedManage: ($) => $.evolve({ failed: false }).run(open()),
      Opened: ($, { opened }) => $.evolve({ failed: !opened }),
      PressedRetry: ($) => $.run(ReadAgain.make())
    },
    view: (h, model) => {
      const { plan, usage } = h.queries
      const retry = {
        what: "your plan",
        tab: "plan",
        onRetry: PlanMessage.PressedRetry(),
        missing: "Your plan"
      } as const
      const used = AsyncResult.isSuccess(usage) ? usage.value : null
      return Loaded(h, plan, retry, (read) =>
        Stack(h, { gap: 6 }).children(
          read === null
            ? Text(h, { tone: "quiet" }).prop("role", "status").children(NO_BILLING)
            : Plan(h, read, used, h.props.now),
          Manage(h, model.failed)
        )
      )
    }
  })
  .pipe(Component.provide(BillingLive))
