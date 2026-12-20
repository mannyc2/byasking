import { describe, expect, it } from "@effect/vitest"
import { Effect, Option, Schema } from "effect"
import { Locator, TestHost } from "effect/ui/testing"
import type { SettingsTab } from "../src/routes.ts"
import { Look, LOOK_KEY } from "../src/services/appearance.ts"
import { Preferences } from "../src/services/storage.ts"
import { type Answer, button, named, tab } from "./support/phone.ts"
import {
  bodies,
  calls,
  EMAIL,
  inSettings,
  onTop,
  open,
  SECRET,
  sectionRoute,
  settingsServer,
  tap,
  top
} from "./support/settings.ts"

describe("SettingsScreen", () => {
  it.live("lists the nine sections, and opens each on its own screen with Back to the list", () =>
    inSettings(settingsServer(), (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        const sections: ReadonlyArray<readonly [string, SettingsTab, Locator.Locator]> = [
          ["Profile", "profile", Locator.text(EMAIL)],
          ["Connected agents", "agents", button("Revoke")],
          ["Tokens", "tokens", button("Make token")],
          ["Tutor key", "key", button("Save key")],
          ["Plan and usage", "plan", button("Manage billing on the web")],
          ["Nudges", "nudges", named("Remind me about reviews")],
          ["Appearance", "appearance", named("Reading pace")],
          ["Export your data", "export", button("Prepare an export")],
          ["Delete your account", "delete", button("Delete account")]
        ]
        for (const [label] of sections) yield* play.expect(button(label)).toExist()
        yield* play.expect(button("Sign out")).toExist()
        for (const [label, tabName, shown] of sections) {
          yield* open(opened, label)
          expect(top(opened)).toEqual(sectionRoute(tabName))
          yield* play.expect(shown).toExist()
          yield* play.fire(button("Settings"), "press", tap)
          expect(top(opened)).toEqual(sectionRoute())
        }
      })
    )
  )

  it.live("says who's signed in and when reminders come on the list", () =>
    inSettings(settingsServer(), ({ play }) =>
      Effect.gen(function* () {
        const profile = play.root.get(button("Profile"))
        expect(profile._tag === "Text" ? undefined : profile.props["accessibilityValue"]).toEqual({ text: EMAIL })
        yield* play.expect(Locator.text("At 08:30")).toExist()
      })
    )
  )

  it.live("saves the nudge time from the native time field, and turns nudges off with the switch", () =>
    inSettings(settingsServer(), (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Nudges")
        yield* play.expect(named("When, hour")).toExist()
        yield* play.fire(named("When, hour"), "accessibilityAction", { actionName: "increment" })
        yield* play.expect(Locator.text("Saved", { exact: true })).toExist()
        expect(bodies(opened, "PATCH", "/api/settings")).toEqual([{ nudgeTime: "09:30" }])
        yield* play.fire(named("When, minute"), "accessibilityAction", { actionName: "decrement" })
        yield* play.expect(Locator.text("Saved", { exact: true })).toExist()
        expect(bodies(opened, "PATCH", "/api/settings").at(-1)).toEqual({ nudgeTime: "09:25" })
        yield* play.fire(named("Remind me about reviews"), "change", { checked: false })
        yield* play.expect(named("When, hour")).toBeAbsent()
        expect(bodies(opened, "PATCH", "/api/settings").at(-1)).toEqual({ nudgesEnabled: false })
      })
    )
  )

  it.live("mints a token, shows its secret once with Copy through the share sheet, and revokes one", () => {
    const server = settingsServer()
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { device, play } = opened
        yield* open(opened, "Tokens")
        yield* play.fire(button("Revoke"), "press", tap)
        yield* play.fire(button("Revoke token"), "press", tap)
        yield* play.expect(button("Revoke token")).toBeAbsent()
        expect(calls(opened, "DELETE", "/api/tokens/tok_laptop")).toBe(1)

        yield* play.fire(named("Name"), "input", { value: "phone" })
        yield* play.fire(named("See and record"), "press", tap)
        yield* play.fire(button("Make token"), "press", tap)
        yield* play.expect(Locator.text(SECRET)).toExist()
        expect(bodies(opened, "POST", "/api/tokens")).toEqual([
          { name: "phone", agent: "other", scopes: ["tutor:read", "tutor:write"] }
        ])
        yield* play.fire(button("Copy"), "press", tap)
        device.answerShare("com.apple.UIKit.activity.CopyToPasteboard")
        yield* play.expect(button("Copied")).toExist()
        yield* play.fire(button("Done"), "press", tap)
        yield* play.expect(Locator.text(SECRET)).toBeAbsent()
        expect(server.state.tokens.map((token) => token["name"])).toEqual(["phone"])
      })
    )
  })

  it.live("asks for a fresh sign-in when the server wants one before minting", () =>
    inSettings(settingsServer({ freshSignIn: false }), (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Tokens")
        yield* play.fire(named("Name"), "input", { value: "phone" })
        yield* play.fire(button("Make token"), "press", tap)
        yield* play.expect(Locator.text("This needs a recent sign-in")).toExist()
        yield* play.expect(Locator.text(SECRET)).toBeAbsent()
      })
    )
  )

  it.live("saves a tutor key, refuses one that isn't Anthropic's, and removes it", () => {
    const server = settingsServer()
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Tutor key")
        yield* play.fire(named("Your Anthropic key"), "input", { value: "not-a-key" })
        yield* play.fire(button("Save key"), "press", tap)
        yield* play.expect(Locator.text("That isn't an Anthropic API key")).toExist()

        yield* play.fire(named("Your Anthropic key"), "input", { value: "sk-ant-api03-secret-wxyz" })
        yield* play.fire(button("Save key"), "press", tap)
        yield* play.expect(button("Remove key")).toExist()
        expect(bodies(opened, "PUT", "/api/keys/anthropic").at(-1)).toEqual({ key: "sk-ant-api03-secret-wxyz" })
        expect(server.state.key.lastFour).toBe("wxyz")
        yield* play.expect(Locator.text("sk-ant-api03-secret-wxyz")).toBeAbsent()

        yield* play.fire(button("Remove key"), "press", tap)
        yield* play.expect(button("Save key")).toExist()
        expect(calls(opened, "DELETE", "/api/keys/anthropic")).toBe(1)
        expect(server.state.key.configured).toBe(false)
      })
    )
  })

  it.live("asks in an alert before deleting, keeps the learner in for the 7 days, and cancels the deletion", () => {
    const server = settingsServer()
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { device, play } = opened
        yield* open(opened, "Delete your account")
        yield* play.fire(button("Delete account"), "press", tap)
        const asked = device.log().filter((entry) => JSON.stringify(entry).includes("Delete your account?"))
        expect(JSON.stringify(asked)).toContain("You can cancel here until")
        device.answerAlert("Cancel")
        yield* TestHost.settle
        expect(calls(opened, "POST", "/api/account/delete")).toBe(0)
        expect(top(opened)).toEqual(sectionRoute("delete"))

        yield* play.fire(button("Delete account"), "press", tap)
        device.answerAlert("Delete account")
        yield* play.expect(button("Cancel deletion")).toExist()
        expect(calls(opened, "POST", "/api/account/delete")).toBe(1)
        expect(server.state.account.status).toBe("deleting")
        // Still signed in, on the same screen, with the day it goes.
        expect(calls(opened, "POST", "/auth/sign-out")).toBe(0)
        expect(top(opened)).toEqual(sectionRoute("delete"))
        yield* play.expect(tab("Settings")).toExist()
        yield* play.expect(Locator.text("Your account will be deleted on", { exact: false })).toExist()
        yield* play.expect(button("Delete account")).toBeAbsent()

        yield* play.fire(button("Cancel deletion"), "press", tap)
        yield* play.expect(Locator.text("Deletion cancelled. Your account stays as it is.")).toExist()
        expect(calls(opened, "POST", "/api/account/delete/undo")).toBe(1)
        expect(server.state.account.status).toBe("active")
      })
    )
  })

  it.live("shows the deletion already scheduled, with Cancel deletion, on signing in during the 7 days", () => {
    const server = settingsServer()
    server.state.account = { status: "deleting", deleteAfter: "2026-12-27T09:00:00.000Z" }
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Delete your account")
        yield* play.expect(Locator.text("Your account will be deleted on", { exact: false })).toExist()
        yield* play.expect(button("Cancel deletion")).toExist()
      })
    )
  })

  it.live("sends a fresh sign-in link when deleting needs one", () => {
    const server = settingsServer({ freshSignIn: false })
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { device, play } = opened
        yield* open(opened, "Delete your account")
        yield* play.fire(button("Delete account"), "press", tap)
        device.answerAlert("Delete account")
        yield* play.expect(button("Send link")).toExist()
        yield* play.fire(button("Send link"), "press", tap)
        yield* play.expect(button("Send it again")).toExist()
        expect(server.state.links).toEqual([EMAIL])
        expect(calls(opened, "POST", "/auth/sign-out")).toBe(0)
      })
    )
  })

  it.live("keeps the appearance on the phone and with the account", () =>
    inSettings(settingsServer(), (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Appearance")
        yield* play.fire(named("Theme"), "change", { index: 1 })
        yield* play.fire(named("Reading pace"), "accessibilityAction", { actionName: "increment" })
        yield* play.expect(named("Reading pace")).toExist()
        const kept = yield* Effect.flatMap(Preferences, (preferences) => preferences.get(LOOK_KEY))
        const look = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Look))(Option.getOrUndefined(kept))
        expect(look).toMatchObject({ theme: "dark", wpm: 275 })
        expect(bodies(opened, "PATCH", "/api/settings").at(-1)).toEqual({
          appearance: { theme: "dark", motion: "device", pace: 275 }
        })
        const schemes = opened.device.log().filter((entry) => JSON.stringify(entry).includes("dark"))
        expect(schemes.length).toBeGreaterThan(0)
      })
    )
  )

  it.live("revokes an agent's access after its dialog, and signs out from Profile", () => {
    const server = settingsServer()
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Connected agents")
        yield* play.fire(button("Revoke"), "press", tap)
        yield* play.fire(button("Revoke access"), "press", tap)
        yield* play.expect(button("Revoke access")).toBeAbsent()
        expect(calls(opened, "DELETE", "/api/grants/grant_cursor")).toBe(1)
        yield* play.fire(button("Settings"), "press", tap)

        yield* open(opened, "Profile")
        yield* play.fire(onTop(button("Sign out")), "press", tap)
        yield* play.expect(tab("Settings")).toBeAbsent()
        expect(top(opened)?._tag).toBe("SignIn")
      })
    )
  })

  it.live("shows a revoke working with its dialog open, says why one failed, and revokes on another try", () => {
    const server = settingsServer()
    let release = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    let tries = 0
    const answer = (url: URL, method: string, body: string | undefined): Answer => {
      if (method !== "DELETE" || url.pathname !== "/api/grants/grant_cursor") return server.answer(url, method, body)
      tries += 1
      const down = () => Response.json({ error: "unavailable" }, { status: 500 })
      return tries === 1 ? Effect.promise(() => held.then(down)) : server.answer(url, method, body)
    }
    return inSettings({ answer }, (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Connected agents")
        yield* play.expect(Locator.text("Cursor")).toExist()
        yield* play.fire(button("Revoke"), "press", tap)
        yield* play.expect(Locator.text("It can't record checks and sessions")).toExist()
        yield* play.fire(button("Revoke access"), "press", tap)
        // Working: the dialog stays, and neither of its buttons sends anything.
        yield* play.expect(button("Revoking")).toExist()
        yield* play.expect(button("Revoke access")).toBeAbsent()
        release()
        yield* play.expect(Locator.text("Access didn't save. Try again.")).toExist()
        yield* play.expect(button("Revoke access")).toExist()
        expect(server.state.grants).toHaveLength(1)
        yield* play.fire(button("Revoke access"), "press", tap)
        yield* play.expect(button("Revoke access")).toBeAbsent()
        yield* play.expect(Locator.text("No agents connected")).toExist()
        expect(tries).toBe(2)
        expect(server.state.grants).toEqual([])
      })
    )
  })

  it.live("lists the agents it knows with no way to revoke one while the server has no grants", () =>
    inSettings(settingsServer({ grants: false }), (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Connected agents")
        yield* play.expect(Locator.text("Cursor")).toExist()
        yield* play
          .expect(Locator.text("Revoke it on the web, in Settings, under Connected agents", { exact: false }))
          .toExist()
        yield* play.expect(button("Revoke")).toBeAbsent()
        expect(opened.api.requests.filter(({ method }) => method === "DELETE")).toEqual([])
      })
    )
  )

  it.live("prepares an export and hands it to the share sheet", () =>
    inSettings(settingsServer(), (opened) =>
      Effect.gen(function* () {
        const { device, play } = opened
        yield* open(opened, "Export your data")
        yield* play.fire(button("Prepare an export"), "press", tap)
        yield* play.expect(button("Share export")).toExist()
        device.answerShare()
        yield* play.expect(Locator.text("Your export is ready, with 0 events")).toExist()
        expect(calls(opened, "GET", "/api/export")).toBe(1)
      })
    )
  )
})
