import { describe, expect, it } from "@effect/vitest"
import { DateTime } from "effect"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { EVIDENCE_TITLE, quoted, type WhyContent, whyFailed, type WhyPanelOptions, whySheet } from "../src/logic.ts"
import * as native from "../src/native.ts"
import * as web from "../src/web.ts"
import { type Sent, button, itOnPhone, itOnWeb, onPhone, onWeb, send } from "./support/hosts.ts"

const now = DateTime.makeZonedUnsafe("2026-12-19T10:00:00Z", { timeZone: "Europe/London" })

const ready: WhyContent<Sent> = {
  _tag: "Ready",
  claim: "You treated knowing as all or nothing.",
  evidence: [
    // The same words twice, from two answers: each still gets a place of its own.
    { quote: "you either know it or you don't", from: "Your answer on Tuesday" },
    { quote: "you either know it or you don't", from: "Your answer today" }
  ],
  made: { by: "claude_code", at: DateTime.add(now, { hours: -2 }), now }
}
const panel = (content: WhyContent<Sent>): WhyPanelOptions<Sent> => ({
  key: "why",
  open: true,
  onClose: send("closed"),
  content
})
describe("whySheet", () => {
  it("sits beside the stage, under the action's own words", () => {
    expect(whySheet(panel(ready))).toEqual({
      key: "why",
      open: true,
      onClose: send("closed"),
      title: "Why the tutor thinks this",
      beside: true
    })
  })

  it("quotes the learner's words, and tries the reasons again", () => {
    expect(quoted("half")).toBe("“half”")
    expect(whyFailed(send("retried"))).toEqual({ cause: "failed", what: "the reasons", onRetry: send("retried") })
  })
})

describe("WhyPanel on the web", () => {
  itOnWeb("shows the claim, each quote in quotation marks, and who made it", function* () {
    const play = yield* onWeb((h) => web.WhyPanel(h, panel(ready)))
    yield* play.expect(Locator.text("You treated knowing as all or nothing.")).toExist()
    yield* play.expect(Locator.text(EVIDENCE_TITLE)).toExist()
    yield* play.expect(Locator.text("“you either know it or you don't”")).toHaveCount(2)
    yield* play.expect(Locator.text("Claude Code")).toExist()
  })

  itOnWeb("says it's loading, and offers Try again when it fails", function* () {
    const loading = yield* onWeb((h) => web.WhyPanel(h, panel({ _tag: "Loading" })))
    yield* loading.expect(HtmlLocator.role("status")).toHaveText("Loading")
    const failed = yield* onWeb((h) => web.WhyPanel(h, panel({ _tag: "Failed", onRetry: send("retried") })))
    yield* failed.expect(Locator.text("Couldn't load the reasons")).toExist()
    yield* failed.click(button("Try again"))
    expect(failed.root.model()).toEqual(["retried"])
  })
})

describe("WhyPanel on iOS", () => {
  itOnPhone("shows the same in the system's sheet", function* () {
    const play = yield* onPhone((h) => native.WhyPanel(h, panel(ready)))
    yield* play.expect(Locator.text("Why the tutor thinks this")).toExist()
    yield* play.expect(Locator.text("“you either know it or you don't”")).toHaveCount(2)
  })
})
