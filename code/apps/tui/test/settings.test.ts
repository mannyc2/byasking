import { describe, expect, it } from "@effect/vitest"
import { TestOpenTuiEvents } from "@effect/ui-opentui/testing"
import { Effect, Layer, Option } from "effect"
import { Locator } from "effect/ui/testing"
import { KeptFiles } from "../src/config.ts"
import { DEFAULT_LOOK } from "@tutor/client/look"
import { CurrentLook, themeOf } from "../src/look.ts"
import { at, open, pass, signedIn } from "./support/app.ts"
import { type Answer, fakeTutor, refused } from "./support/tutor.ts"
import * as wire from "./support/wire.ts"

const on = (url: string, answers: Record<string, Answer> = {}, files: Readonly<Record<string, string>> = signedIn) => {
  const tutor = fakeTutor(answers)
  return { tutor, layer: at(url, tutor, files) }
}

const PORTAL = "https://billing.stripe.com/p/session/test_1"

/** The `index`th Revoke button: grants come first, then tokens. */
const revoke = (index: number) =>
  Locator.make(`Revoke ${index}`, (root) =>
    Locator.all(root, Locator.text("Revoke", { exact: true })).slice(index, index + 1)
  )

/** What look.json holds on the computer. */
const keptLook = Effect.flatMap(KeptFiles, ({ read }) => read("look.json")).pipe(
  Effect.map(Option.match({ onNone: () => null, onSome: (text): unknown => JSON.parse(text) }))
)

describe("The look", () => {
  it("is light until someone asks for dark, and system follows the terminal", () => {
    expect(DEFAULT_LOOK.theme).toBe("light")
    expect([themeOf("light", "dark"), themeOf("dark", "light"), themeOf("system", "dark")]).toEqual([
      "light",
      "dark",
      "dark"
    ])
  })

  it.effect("keeps a theme from --theme for this run only, and one picked in Settings for the next", () =>
    Effect.gen(function* () {
      const look = yield* CurrentLook
      expect((yield* look.get).theme).toBe("dark")
      yield* look.set({ ...(yield* look.get), motion: "reduce" })
      expect(yield* keptLook).toMatchObject({ theme: "light", motion: "reduce" })
      yield* look.set({ ...(yield* look.get), theme: "system" })
      expect(yield* keptLook).toMatchObject({ theme: "system", motion: "reduce" })
    }).pipe(Effect.provide(CurrentLook.layerWith("dark").pipe(Layer.provideMerge(KeptFiles.layerMemory()))))
  )

  it.effect("opens Appearance on Light with nothing kept, and keeps Dark once it's picked", () => {
    const { layer } = on("/settings?tab=appearance", {}, signedIn)
    return Effect.gen(function* () {
      const play = yield* open
      expect((yield* Effect.flatMap(CurrentLook, ({ get }) => get)).theme).toBe("light")
      yield* play.click("Dark")
      yield* pass("1 second")
      expect((yield* Effect.flatMap(CurrentLook, ({ get }) => get)).theme).toBe("dark")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })
})

describe("Plan and billing", () => {
  it.effect("shows the plan, the month's spend and when it starts over, and manages billing in the browser", () => {
    const { layer, tutor } = on("/settings?tab=plan", {
      "GET /api/billing/plan": () => wire.plan,
      "POST /api/billing/portal": () => ({ url: PORTAL })
    })
    return Effect.gen(function* () {
      const play = yield* open
      const said = play.root.text()
      for (const words of ["Pro", "Active", "Renews on", "5 January", "$1.50 of $5.00 used"]) {
        expect(said).toContain(words)
      }
      expect(said).toContain("The budget starts over on 1 January 2027.")
      yield* play.click("Manage billing")
      yield* pass("1 second")
      expect(tutor.to("POST", "/api/billing/portal")).toHaveLength(1)
      expect(tutor.browsed).toEqual([PORTAL])
      expect(play.root.text()).toContain("It's open in your browser.")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("goes to the website's plan settings when no page is made, and shows it to copy with no browser", () => {
    const { layer, tutor } = on("/settings?tab=plan", {
      "GET /api/billing/plan": () => ({ ...wire.plan, plan: "free", status: null, manageable: false }),
      "POST /api/billing/checkout": () => refused(403, { _tag: "ScopeMissing", needed: "tutor:manage" })
    })
    tutor.computer.screen = false
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.click("Upgrade to Pro")
      yield* pass("1 second")
      expect(tutor.to("POST", "/api/billing/checkout")).toHaveLength(1)
      expect(play.root.text()).toContain("No browser here could open it.")
      expect(play.root.text()).toContain("https://tutor.test/settings?tab=billing")
      yield* play.click("Copy")
      yield* pass("1 second")
      const host = yield* TestOpenTuiEvents.TestOpenTuiHost
      expect(host.clipboard.get("clipboard")).toBe("https://tutor.test/settings?tab=billing")
      expect(play.root.text()).toContain("Copied")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("says billing is off when the server has it switched off, and points to the website", () => {
    const { layer, tutor } = on("/settings?tab=plan", {
      "GET /api/billing/plan": () => refused(503, { _tag: "BillingUnavailable" })
    })
    return Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("Plans and billing aren't available from this server yet.")
      yield* play.click("Open the website")
      yield* pass("1 second")
      expect(tutor.browsed).toEqual(["https://tutor.test/settings?tab=billing"])
      expect(tutor.asked.filter(({ method }) => method === "POST")).toEqual([])
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("says when the learner's own key runs the tutor, and when the budget is nearly spent", () => {
    const own = on("/settings?tab=plan", {
      "GET /api/billing/plan": () => ({ ...wire.plan, spend: { ...wire.plan.spend, byoActive: true } })
    })
    const nearly = on("/settings?tab=plan", {
      "GET /api/billing/plan": () => ({
        ...wire.plan,
        spend: { ...wire.plan.spend, percentUsed: 84, warningAt80: true }
      })
    })
    return Effect.gen(function* () {
      const ownText = yield* Effect.scoped(Effect.map(open, (play) => play.root.text())).pipe(Effect.provide(own.layer))
      expect(ownText).toContain("Your own Anthropic key runs the tutor")
      expect(ownText).not.toContain("$1.50")
      const nearlyText = yield* Effect.scoped(Effect.map(open, (play) => play.root.text())).pipe(
        Effect.provide(nearly.layer)
      )
      expect(nearlyText).toContain("You've used 84% of this month's budget.")
    })
  })
})

describe("Connected agents", () => {
  const listed = {
    "GET /api/whoami": () => wire.manager,
    "GET /api/grants": () => ({ grants: [wire.grant] })
  }

  it.effect("lists grants with tokens, and revokes a grant once its dialog is confirmed", () => {
    const { layer, tutor } = on("/settings?tab=agents", {
      ...listed,
      "DELETE /api/grants/grant-1": () => new Response(null, { status: 204 })
    })
    return Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("claude.ai")
      expect(play.root.text()).toContain("Laptop")
      yield* play.click(revoke(0))
      // The dialog names what the grant could do, and Claude Code's token could also record checks.
      expect(play.root.text()).toContain("It can't see your courses and levels")
      expect(play.root.text()).not.toContain("It can't record checks")
      tutor.answers["GET /api/grants"] = () => ({ grants: [] })
      yield* play.click("Revoke access")
      yield* pass("1 second")
      expect(tutor.to("DELETE", "/api/grants/grant-1")).toHaveLength(1)
      expect(tutor.to("DELETE", "/api/tokens/token-1")).toEqual([])
      expect(play.root.text()).not.toContain("claude.ai")
      expect(play.root.text()).not.toContain("It can't see your courses and levels")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("keeps the dialog open with what went wrong when the server refuses", () => {
    const { layer, tutor } = on("/settings?tab=agents", { ...listed, "DELETE /api/grants/grant-1": () => refused(500) })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.click(revoke(0))
      yield* play.click("Revoke access")
      yield* pass("1 second")
      expect(tutor.to("DELETE", "/api/grants/grant-1")).toHaveLength(1)
      expect(play.root.text()).toContain("Access didn't save. Try again.")
      expect(play.root.text()).toContain("claude.ai")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("revokes a token by its own route, and lists only tokens when no grant was given", () => {
    const { layer, tutor } = on("/settings?tab=agents", {
      ...listed,
      "GET /api/grants": () => ({ grants: [] }),
      "DELETE /api/tokens/token-1": () => new Response(null, { status: 204 })
    })
    return Effect.gen(function* () {
      const play = yield* open
      expect(tutor.to("GET", "/api/grants")).toHaveLength(1)
      expect(play.root.text()).toContain("Laptop")
      expect(play.root.text()).not.toContain("claude.ai")
      yield* play.click(revoke(0))
      yield* play.click("Revoke access")
      yield* pass("1 second")
      expect(tutor.to("DELETE", "/api/tokens/token-1")).toHaveLength(1)
    }).pipe(Effect.provide(layer), Effect.scoped)
  })
})

describe("The Anthropic key", () => {
  it.effect("is said to be there still when it couldn't be removed, and can be removed again", () => {
    const { layer, tutor } = on("/settings?tab=key", {
      "GET /api/whoami": () => wire.manager,
      "GET /api/keys/anthropic": () => ({ configured: true, lastFour: "wxyz", updatedAt: null }),
      "DELETE /api/keys/anthropic": () => refused(500)
    })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.click("Remove key")
      yield* pass("1 second")
      expect(play.root.text()).toContain("The key is still here. Try again.")
      yield* play.click("Remove key")
      yield* pass("1 second")
      expect(tutor.to("DELETE", "/api/keys/anthropic")).toHaveLength(2)
    }).pipe(Effect.provide(layer), Effect.scoped)
  })
})

describe("Deleting the account", () => {
  it.effect("says the account goes 7 days after it's confirmed, as the server keeps it", () =>
    Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("Everything goes 7 days after you confirm.")
    }).pipe(Effect.provide(on("/settings?tab=delete", { "GET /api/whoami": () => wire.manager }).layer), Effect.scoped)
  )
})

describe("What this terminal's sign-in may not do", () => {
  const mayNot = () => refused(403, { _tag: "ScopeMissing", needed: "tutor:manage" })

  it.effect.each([
    ["agents", "connections", "Agents are let in and disconnected on the website."],
    ["tokens", "connections", "Tokens are made and revoked on the website."],
    ["key", "connections", "Your Anthropic key is saved and removed on the website."],
    ["notifications", "notifications", "Notifications are set on the website."],
    ["nudges", "notifications", "Notifications are set on the website."],
    ["export", "data", "Your data is exported on the website."],
    ["delete", "data", "Your account is deleted on the website."]
  ])("sends %s to the website, with no form that would be refused", ([tab, webTab, says]) => {
    const { layer, tutor } = on(`/settings?tab=${tab}`)
    return Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain(says)
      yield* play.click("Open the website")
      yield* pass("1 second")
      expect(tutor.browsed).toEqual([`https://tutor.test/settings?tab=${webTab}`])
      expect(tutor.to("GET", "/api/tokens")).toEqual([])
      expect(tutor.asked.filter(({ method }) => method !== "GET")).toEqual([])
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("sends the whole history to the website, and shows the address when no browser here can open it", () => {
    const { layer, tutor } = on("/history", { "GET /api/export": mayNot })
    tutor.computer.screen = false
    return Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("Your whole history is on the website.")
      yield* play.click("Open the website")
      yield* pass("1 second")
      expect(play.root.text()).toContain("https://tutor.test/history")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("says where a time zone is changed when the server refuses it here", () => {
    const { layer } = on("/settings", { "PATCH /api/settings": mayNot })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.click("UTC")
      yield* pass("1 second")
      expect(play.root.text()).toContain("https://tutor.test/settings?tab=profile")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })
})
