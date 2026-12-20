import { OpenTui, OpenTuiCommand } from "@effect/ui-opentui"
import { Command as Copyable, Facts, Meter, Notice, Pressable, Stack, Text } from "@tutor/design-system/tui"
import { type DateTime, Effect, Schema } from "effect"
import { Command, Component, UiSchema } from "effect/ui"
import { GetPlan, OpenBilling } from "../../account.ts"
import type { PlanSummary } from "../../accountApi.ts"
import {
  billingAction,
  budgetWarning,
  NO_BILLING,
  NO_BROWSER,
  OPENED,
  periodEnd,
  planName,
  spendOf,
  standing,
  startsOver
} from "../../views/plan.ts"
import { Loaded } from "./common.ts"

const Page = Schema.Literals(["checkout", "portal", "settings"])

const Message = UiSchema.TaggedEnum({
  PressedBilling: { page: Page },
  Opened: { url: Schema.String, opened: Schema.Boolean },
  PressedCopy: {},
  Copied: {},
  PressedRetry: {}
})

const ReadAgain = Command.make("ReadPlanAgain", {}, () => Effect.as(GetPlan.invalidate(), Component.noop))

const Opened = Schema.Struct({ url: Schema.String, opened: Schema.Boolean })

/** Where the learner went to pay: open in their browser, or an address to copy when no browser here could show it. */
const Away = <M>(
  h: OpenTui.Tags<M>,
  away: typeof Opened.Type,
  o: { readonly copied: boolean; readonly onCopy: M; readonly onRetry: M }
) =>
  away.opened
    ? Stack(h, { gap: 1 }).children(
        Text(h).children(OPENED),
        Pressable(h, { label: "Read my plan again", size: "small", emphasis: "bare", onPress: o.onRetry })
      )
    : Stack(h, { gap: 1 }).children(
        Text(h).children(NO_BROWSER),
        Copyable(h, { label: "The billing page", command: away.url, copied: o.copied, onCopy: o.onCopy })
      )

const Plan = <M>(h: OpenTui.Tags<M>, plan: PlanSummary, o: { readonly now: DateTime.Zoned }) => {
  const ends = periodEnd(plan, o.now)
  const spend = spendOf(plan)
  const warning = budgetWarning(plan)
  return Stack(h, { gap: 2 }).children(
    Facts(h, { layout: "rows" }, [
      { label: "Plan", value: planName(plan) },
      { label: "Status", value: standing(plan) },
      ...(ends === null ? [] : [ends])
    ]),
    spend._tag === "Budget"
      ? Meter(h, { label: "This month's budget", value: spend.used, max: spend.cap, words: spend.words, size: "full" })
      : Text(h, { tone: "quiet" }).children(spend.words),
    warning !== null && Notice(h, { text: warning }),
    spend._tag === "Budget" && Text(h, { tone: "quiet" }).children(startsOver(plan, o.now))
  )
}

/** The learner's plan and this month's spend, with the way to pay or manage it in a browser. */
export const PlanTab = OpenTui.component({
  name: "PlanTab",
  props: Schema.Struct({ now: Schema.DateTimeZoned }),
  model: Schema.Struct({ working: Schema.Boolean, away: Schema.NullOr(Opened), copied: Schema.Boolean }),
  message: Message,
  queries: { plan: { query: GetPlan, args: () => ({}) } }
}).make({
  init: () => ({ working: false, away: null, copied: false }),
  update: {
    PressedBilling: ($, { page }) => {
      if ($.model.working) return $.model
      return $.evolve({ working: true, away: null, copied: false }).run(
        OpenBilling.make({ page }).pipe(Command.map((away) => Message.Opened(away)))
      )
    },
    Opened: ($, away) => $.evolve({ working: false, away }),
    PressedCopy: ($) => {
      const { away } = $.model
      if (away === null) return $.model
      return $.run(
        OpenTuiCommand.WriteClipboardText.make({ text: away.url }).pipe(
          Command.map(({ status }) => (status === "written" || status === "sent" ? Message.Copied() : Component.noop))
        )
      )
    },
    Copied: ($) => $.evolve({ copied: true }),
    PressedRetry: ($) => $.evolve({ away: null }).run(ReadAgain.make())
  },
  view: (h, model) =>
    Loaded(h, h.queries.plan, { what: "your plan", onRetry: Message.PressedRetry() }, (plan) => {
      const action = plan === null ? { label: "Open the website", page: "settings" as const } : billingAction(plan)
      return Stack(h, { gap: 4 }).children(
        plan === null ? Text(h, { tone: "quiet" }).children(NO_BILLING) : Plan(h, plan, { now: h.props.now }),
        action !== null &&
          Pressable(h, {
            label: model.working ? "Opening" : action.label,
            disabled: model.working,
            onPress: Message.PressedBilling({ page: action.page })
          }),
        model.away !== null &&
          Away(h, model.away, {
            copied: model.copied,
            onCopy: Message.PressedCopy(),
            onRetry: Message.PressedRetry()
          })
      )
    })
})
