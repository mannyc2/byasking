import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { Locator } from "effect/ui/testing"
import { BILLING_ADDRESS, NO_BILLING, NOT_OPENED } from "../src/screens/settings/planWords.ts"
import { button, named } from "./support/phone.ts"
import { inSettings, type Opened, open, proPlan, settingsServer } from "./support/settings.ts"

const opened = ({ device }: Opened) => device.log().flatMap((entry) => (entry._tag === "OpenURL" ? [entry.url] : []))

const meter = (opened: Opened) =>
  opened.play.root
    .all(named("This month's budget"))
    .map((node) => (node._tag === "Text" ? undefined : node.props["accessibilityValue"]))

describe("Plan and usage", () => {
  it.live("shows the plan, the month's budget as a meter, what spent it, and opens billing in Safari", () =>
    inSettings(settingsServer(), (it) =>
      Effect.gen(function* () {
        const { play } = it
        yield* open(it, "Plan and usage")
        yield* play.expect(Locator.text("Pro")).toExist()
        yield* play.expect(Locator.text("Active")).toExist()
        yield* play.expect(Locator.text("Renews on")).toExist()
        yield* play.expect(Locator.text("This plan's budget")).toExist()
        expect(meter(it)).toEqual([{ text: "$1.50 of $5.00 used" }])
        yield* play.expect(Locator.text("The budget starts over on", { exact: false })).toExist()
        yield* play.expect(Locator.text("Conversation")).toExist()
        yield* play.expect(Locator.text("$1.10")).toExist()
        yield* play.expect(Locator.text("Grading answers")).toExist()
        // A source that spent nothing isn't listed.
        yield* play.expect(Locator.text("Narration")).toBeAbsent()
        yield* play.fire(button("Manage billing on the web"), "press", { x: 0, y: 0 })
        yield* play.expect(Locator.text(NOT_OPENED)).toBeAbsent()
        expect(opened(it)).toEqual([BILLING_ADDRESS])
      })
    )
  )

  it.live("says the learner's own key runs the tutor, with no meter, and warns of a budget nearly spent", () =>
    Effect.gen(function* () {
      yield* inSettings(settingsServer({ billing: proPlan({ byoActive: true }) }), (it) =>
        Effect.gen(function* () {
          yield* open(it, "Plan and usage")
          yield* it.play.expect(Locator.text("Your own Anthropic key")).toExist()
          yield* it.play.expect(Locator.text("Your key runs the tutor, so none of the budget is used.")).toExist()
          expect(meter(it)).toEqual([])
          yield* it.play.expect(Locator.text("Conversation")).toBeAbsent()
        })
      )
      const nearly = proPlan({ usedMicroCents: 420_000_000, percentUsed: 84, warningAt80: true })
      yield* inSettings(settingsServer({ billing: nearly }), (it) =>
        Effect.gen(function* () {
          yield* open(it, "Plan and usage")
          yield* it.play.expect(Locator.text("You've used 84% of this month's budget.")).toExist()
        })
      )
    })
  )

  it.live.each([404, 503])("sends the learner to the web when the server answers %i", (status) =>
    inSettings(settingsServer({ billing: status }), (it) =>
      Effect.gen(function* () {
        yield* open(it, "Plan and usage")
        yield* it.play.expect(Locator.text(NO_BILLING)).toExist()
        yield* it.play.expect(Locator.text("Something went wrong", { exact: false })).toBeAbsent()
        yield* it.play.fire(button("Manage billing on the web"), "press", { x: 0, y: 0 })
        expect(opened(it)).toEqual([BILLING_ADDRESS])
      })
    )
  )

  it.live("says when Safari couldn't open billing", () =>
    inSettings(settingsServer(), (it) =>
      Effect.gen(function* () {
        it.device.setOpenable(() => false)
        yield* open(it, "Plan and usage")
        yield* it.play.fire(button("Manage billing on the web"), "press", { x: 0, y: 0 })
        yield* it.play.expect(Locator.text(NOT_OPENED)).toExist()
      })
    )
  )
})
