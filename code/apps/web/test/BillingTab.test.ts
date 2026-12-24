import { afterEach, describe, expect, it } from "@effect/vitest"
import { SpendSnapshot } from "@tutor/core/capabilities/billing"
import { Effect, Schema } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { vi } from "vitest"
import { dollars, filledPercent, planName, spendWords, standingOf } from "../src/services/settings/billingWords.ts"
import { button, heading, link, morning, open, openApp } from "./support/app.ts"
import { separatorsIn } from "./support/records.ts"

const text = (words: string) => Locator.text(words, { exact: false })
const meter = HtmlLocator.role("meter", { name: "This month's model budget" })
const tab = (name: string) => HtmlLocator.role("tab", { name })

/** A cent is a million micro-cents. */
const cents = (n: number) => n * 1_000_000

const period = { monthKey: "2026-12", startsAt: "2026-12-01T00:00:00.000Z", endsAt: "2027-01-01T00:00:00.000Z" }
const spendOf = (used: number, cap: number, byoActive = false) => ({
  monthKey: "2026-12",
  usedMicroCents: cents(used),
  capMicroCents: cents(cap),
  percentUsed: cap === 0 ? 0 : Math.floor((used / cap) * 100),
  warningAt80: cap > 0 && used * 100 >= cap * 80,
  exhausted: cap > 0 && used >= cap,
  byoActive
})

const free = {
  plan: "free",
  status: null,
  currentPeriodEnd: null,
  cancelAtPeriodEnd: false,
  manageable: false,
  pays: null,
  period,
  spend: spendOf(0, 0)
}
const pro = (used: number, more: Partial<typeof free> = {}) => ({
  ...free,
  plan: "pro",
  status: "active",
  currentPeriodEnd: "2027-01-03T00:00:00.000Z",
  manageable: true,
  pays: "platform",
  spend: spendOf(used, 500),
  ...more
})
const usage = (used: number) => ({
  period,
  spend: spendOf(used, 500),
  sources: [
    { source: "chat", calls: 42, inputTokens: 120_000, outputTokens: 8_000, microCents: cents(used - 40) },
    { source: "grader", calls: 12, inputTokens: 9_000, outputTokens: 1_000, microCents: cents(30) },
    { source: "beat_writer", calls: 2, inputTokens: 4_000, outputTokens: 2_000, microCents: cents(10) },
    { source: "narration", calls: 0, inputTokens: 0, outputTokens: 0, microCents: 0 },
    { source: "course_draft", calls: 0, inputTokens: 0, outputTokens: 0, microCents: 0 }
  ]
})

/** Where `LeaveFor` sent the page, in place of a real `location`. */
const leaving = () => {
  const went: Array<string> = []
  // The app's HttpClient reads its origin from `location` too.
  vi.stubGlobal(
    "location",
    Object.assign(new URL("https://tutor.test/"), { assign: (to: string) => void went.push(to) })
  )
  return went
}

const billing = (plan: unknown, used = 0, more: Record<string, () => Response> = {}) =>
  open("/settings?tab=billing", {
    answers: {
      "/api/billing/plan": () => Response.json(plan),
      "/api/billing/usage": () => Response.json(usage(used)),
      ...more
    }
  })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("the Plan & billing tab", () => {
  it.effect("shows the free plan, sends the learner to Stripe's checkout, and has no separators", () => {
    const { api, layer } = billing(free, 0, {
      "/api/billing/checkout": () => Response.json({ url: "https://checkout.stripe.com/c/pay" })
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const went = leaving()
      const play = yield* openApp
      yield* play.expect(tab("Plan & billing")).toHaveAttributes({ "aria-selected": "true" })
      expect(play.root.head().title).toBe("Plan & billing settings in Socratic tutor")
      yield* play.expect(heading("Free")).toExist()
      yield* play.expect(text("The free plan doesn't pay for the tutor's model.")).toExist()
      yield* play.expect(link("Your Anthropic key")).toHaveAttributes({ href: "/settings?tab=connections" })
      // No budget, so no meter and no table of what spent it.
      yield* play.expect(meter).toBeAbsent()
      yield* play.expect(HtmlLocator.role("table")).toBeAbsent()
      expect(separatorsIn(play.root.text())).toEqual([])
      yield* play.click(button("Upgrade to Hosted Pro"))
      expect(api.requests.filter(({ path }) => path === "/api/billing/checkout").map(({ method }) => method)).toEqual([
        "POST"
      ])
      expect(went).toEqual(["https://checkout.stripe.com/c/pay"])
      // A second press would open a second checkout.
      yield* play.expect(button("Upgrade to Hosted Pro")).toHaveAttributes({ "aria-disabled": "true" })
    }).pipe(Effect.provide(layer))
  })

  it.effect("meters Hosted Pro's month, says when it renews, and lists what spent it", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Hosted Pro")).toExist()
      yield* play.expect(text("Active.")).toExist()
      yield* play.expect(text("Renews on")).toExist()
      yield* play.expect(meter).toHaveAttributes({
        "aria-valuenow": "24",
        "aria-valuetext": "$1.20 of $5.00 used, 24%",
        "data-standing": "fine"
      })
      yield* play.expect(HtmlLocator.role("note")).toBeAbsent()
      yield* play.expect(HtmlLocator.role("rowheader", { name: "Tutoring" })).toExist()
      yield* play.expect(HtmlLocator.role("rowheader", { name: "Checking answers" })).toExist()
      yield* play.expect(HtmlLocator.role("rowheader", { name: "Writing beats" })).toExist()
      yield* play.expect(HtmlLocator.role("rowheader", { name: "Reading aloud" })).toExist()
      yield* play.expect(text("128,000")).toExist()
      yield* play.expect(button("Manage subscription")).toExist()
      yield* play.expect(button("Upgrade to Hosted Pro")).toBeAbsent()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(billing(pro(120), 120).layer))
  )

  it.effect("warns at 80%, says when the budget is spent, and points at the learner's own key", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(meter).toHaveAttributes({ "data-standing": "warning", "aria-valuenow": "84" })
      yield* play
        .expect(HtmlLocator.role("note"))
        .toHaveText(
          "You've used 80% of this month's budget.The tutor keeps going until it's spent. Your own model key can take over from there."
        )
      yield* play.expect(link("Use your own model key")).toHaveAttributes({ href: "/settings?tab=connections" })
    }).pipe(Effect.provide(billing(pro(420), 420).layer))
  )

  it.effect("fills the bar and no further once the cap is passed", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(meter).toHaveAttributes({ "data-standing": "spent", "aria-valuenow": "100" })
      yield* play.expect(text("This month's budget is spent.")).toExist()
    }).pipe(Effect.provide(billing(pro(530), 530).layer))
  )

  it.effect("leaves the budget alone when the learner's own key runs the tutor", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(text("Your own model key runs the tutor")).toExist()
      yield* play.expect(link("Your Anthropic key")).toHaveAttributes({ href: "/settings?tab=connections" })
      yield* play.expect(meter).toBeAbsent()
    }).pipe(Effect.provide(billing(pro(0, { spend: spendOf(0, 500, true) })).layer))
  )

  it.effect("opens Stripe's portal, and says why when it can't", () => {
    const { layer } = billing(pro(10, { cancelAtPeriodEnd: true }), 10, {
      "/api/billing/portal": () => Response.json({ _tag: "PaymentPageFailed", page: "portal" }, { status: 502 })
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const went = leaving()
      const play = yield* openApp
      yield* play.expect(text("Active until the end of this period, then it stops.")).toExist()
      yield* play.expect(text("Ends on")).toExist()
      yield* play.click(button("Manage subscription"))
      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Stripe didn't answer. Nothing was charged. Try again in a minute.")
      expect(went).toEqual([])
      // It can be pressed again.
      yield* play.expect(button("Manage subscription")).toHaveAttributes({ "aria-disabled": false })
    }).pipe(Effect.provide(layer))
  })

  it.effect("says a plan can't be bought without a parent's agreement", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Upgrade to Hosted Pro"))
      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText("A parent or guardian has to agree before a plan can be bought.")
    }).pipe(
      Effect.provide(
        billing(free, 0, {
          "/api/billing/checkout": () => Response.json({ _tag: "ParentalConsentNeeded" }, { status: 403 })
        }).layer
      )
    )
  )

  it.effect("says so when the server has no Stripe set up, and still points at the key", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Upgrade to Hosted Pro"))
      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText("Billing isn't open on this server yet. Nothing was charged.")
      yield* play.expect(link("Your Anthropic key")).toExist()
    }).pipe(
      Effect.provide(
        billing(free, 0, {
          "/api/billing/checkout": () => Response.json({ _tag: "BillingUnavailable" }, { status: 503 })
        }).layer
      )
    )
  )

  it("puts money, the meter and the plan in words", () => {
    expect(dollars(0)).toBe("$0.00")
    expect(dollars(cents(1205))).toBe("$12.05")
    expect(dollars(cents(7))).toBe("$0.07")
    expect(filledPercent({ percentUsed: 130 })).toBe(100)
    expect(standingOf({ exhausted: false, warningAt80: true })).toBe("warning")
    expect(standingOf({ exhausted: true, warningAt80: true })).toBe("spent")
    expect(planName("pro")).toBe("Hosted Pro")
    expect(separatorsIn(spendWords(Schema.decodeSync(SpendSnapshot)(spendOf(120, 500))))).toEqual([])
  })
})
