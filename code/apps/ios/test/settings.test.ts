import { describe, expect, it } from "@effect/vitest"
import { Look } from "@tutor/client/look"
import { zoneName } from "@tutor/ui/account/logic"
import { DateTime, Deferred, Effect, Option, Schema } from "effect"
import { Locator, TestHost } from "effect/ui/testing"
import type { SettingsTab } from "../src/routes.ts"
import { LOOK_KEY } from "../src/services/appearance.ts"
import { Auth } from "../src/services/auth.ts"
import { Preferences } from "../src/services/storage.ts"
import { type Answers, button, named, tab, TOKEN } from "./support/phone.ts"
import {
  bodies,
  calls,
  EMAIL,
  inSettings,
  onTop,
  open,
  RENEWED,
  SECRET,
  sectionRoute,
  settingsServer,
  tap,
  top
} from "./support/settings.ts"

const bearer = Effect.flatMap(Auth, (auth) => auth.bearer)

/** The site's page for the code the phone shows, opened on the phone itself. */
const CODE_PAGE = "https://tutor.byasking.com/device?user_code=WDJB-MJHT"

describe("SettingsScreen", () => {
  it.live("lists the nine sections, and opens each on its own screen with Back to the list", () =>
    inSettings(settingsServer(), (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        const sections: ReadonlyArray<readonly [string, SettingsTab, Locator.Locator]> = [
          ["Profile", "profile", Locator.text(EMAIL)],
          ["Connected agents", "agents", button("Revoke")],
          ["Access tokens", "tokens", button("Make token")],
          ["Anthropic key", "key", button("Save key")],
          ["Plan and usage", "plan", button("Manage billing on the web")],
          ["Notifications", "notifications", named("Email me when reviews are due")],
          ["Appearance", "appearance", named("Motion")],
          ["Export your data", "export", button("Export")],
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

  it.live("saves the reminder's time from the native time field, and turns it off with the switch", () =>
    inSettings(settingsServer(), (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Notifications")
        yield* play.expect(named("Time, hour")).toExist()
        yield* play.fire(named("Time, hour"), "accessibilityAction", { actionName: "increment" })
        yield* play.expect(Locator.text("Saved", { exact: true })).toExist()
        expect(bodies(opened, "PATCH", "/api/settings")).toEqual([{ nudgeTime: "09:30" }])
        yield* play.fire(named("Time, minute"), "accessibilityAction", { actionName: "decrement" })
        yield* play.expect(Locator.text("Saved", { exact: true })).toExist()
        expect(bodies(opened, "PATCH", "/api/settings").at(-1)).toEqual({ nudgeTime: "09:25" })
        yield* play.fire(named("Email me when reviews are due"), "change", { checked: false })
        yield* play.expect(named("Time, hour")).toBeAbsent()
        expect(bodies(opened, "PATCH", "/api/settings").at(-1)).toEqual({ nudgesEnabled: false })
      })
    )
  )

  it.live("mints a token, shows its secret once with Copy through the share sheet, and revokes one", () => {
    const server = settingsServer()
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { device, play } = opened
        yield* open(opened, "Access tokens")
        yield* play.fire(button("Revoke"), "press", tap)
        yield* play.fire(button("Revoke token"), "press", tap)
        yield* play.expect(button("Revoke token")).toBeAbsent()
        expect(calls(opened, "DELETE", "/api/tokens/tok_laptop")).toBe(1)

        yield* play.fire(named("Name"), "input", { value: "phone" })
        yield* play.fire(named("See and record"), "press", tap)
        yield* play.fire(button("Make token"), "press", tap)
        yield* play.expect(Locator.text(SECRET)).toExist()
        expect(bodies(opened, "POST", "/api/tokens")).toEqual([
          { name: "phone", scopes: ["tutor:read", "tutor:write"] }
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

  it.live("signs the phone in again with a code before minting, and keeps what was typed", () => {
    const server = settingsServer({ signIn: "stale" })
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { device, play } = opened
        yield* open(opened, "Access tokens")
        yield* play.fire(named("Name"), "input", { value: "phone" })
        yield* play.fire(named("See and record"), "press", tap)
        yield* play.fire(button("Make token"), "press", tap)
        yield* play.expect(Locator.text("Making a token needs a sign-in from the last ten minutes.")).toExist()
        yield* play.expect(Locator.text("WDJB-MJHT")).toExist()
        yield* play.fire(button("Open the page on this phone"), "press", tap)
        expect(device.log()).toContainEqual({ _tag: "OpenURL", url: CODE_PAGE })
        // It asks for everything the phone does, so the new token can manage the account.
        expect(new URLSearchParams(opened.api.sent("/oauth/device/code")[0]?.body).get("scope")).toBe(
          "tutor:read tutor:write tutor:manage"
        )

        server.approve()
        yield* play.expect(button("Make token")).toExist()
        expect(top(opened)).toEqual(sectionRoute("tokens"))
        // The new token took the old one's place, and the old one is no good to anyone.
        expect(yield* bearer).toEqual(Option.some(RENEWED))
        expect([...server.state.signedIn.keys()]).toEqual([RENEWED])

        yield* play.fire(button("Make token"), "press", tap)
        yield* play.expect(Locator.text(SECRET)).toExist()
        expect(bodies(opened, "POST", "/api/tokens").at(-1)).toEqual({
          name: "phone",
          scopes: ["tutor:read", "tutor:write"]
        })
      })
    )
  })

  it.live("keeps the phone's sign-in when another account approves the code", () => {
    const server = settingsServer({ approvedBy: "bob", signIn: "stale" })
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Anthropic key")
        yield* play.fire(named("Key"), "input", { value: "sk-ant-api03-secret-wxyz" })
        yield* play.fire(button("Save key"), "press", tap)
        yield* play.expect(Locator.text("Saving your key needs a sign-in from the last ten minutes.")).toExist()
        server.approve()
        yield* play.expect(Locator.text("That was another account.")).toExist()
        expect(yield* bearer).toEqual(Option.some(TOKEN))
        // The token it didn't keep is signed out too.
        expect([...server.state.signedIn.keys()]).toEqual([TOKEN])

        yield* play.fire(button("Not now"), "press", tap)
        yield* play.fire(button("Save key"), "press", tap)
        yield* play.expect(Locator.text("Saving your key needs a sign-in from the last ten minutes.")).toExist()
        // The key was still there to send again.
        expect(bodies(opened, "PUT", "/api/keys/anthropic")).toEqual([
          { key: "sk-ant-api03-secret-wxyz" },
          { key: "sk-ant-api03-secret-wxyz" }
        ])
        expect(server.state.key.configured).toBe(false)
      })
    )
  })

  it.live("says what a pasted token can't do, and lets a code take its place", () => {
    const server = settingsServer({ signIn: "pasted" })
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        const instead = "Sign out in Settings, then sign in with a code."
        yield* open(opened, "Connected agents")
        yield* play.expect(Locator.text("This phone's token can't read your agents.")).toExist()
        yield* play.expect(Locator.text(instead)).toExist()
        yield* play.fire(button("Settings"), "press", tap)
        yield* open(opened, "Notifications")
        yield* play.fire(named("Email me when reviews are due"), "change", { checked: false })
        yield* play.expect(Locator.text(`This phone's token can't change that. ${instead}`)).toExist()
        yield* play.fire(button("Settings"), "press", tap)

        server.approve()
        yield* open(opened, "Anthropic key")
        yield* play.fire(named("Key"), "input", { value: "sk-ant-api03-secret-wxyz" })
        yield* play.fire(button("Save key"), "press", tap)
        yield* play.expect(button("Save key")).toExist()
        expect(yield* bearer).toEqual(Option.some(RENEWED))
        yield* play.fire(button("Settings"), "press", tap)
        yield* open(opened, "Connected agents")
        yield* play.expect(Locator.text("Cursor")).toExist()
      })
    )
  })

  it.live("saves the name the tutor uses and the phone's own zone", () => {
    const server = settingsServer()
    server.state.settings["timeZone"] = "Asia/Kathmandu"
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        const here = DateTime.zoneToString(yield* DateTime.CurrentTimeZone)
        yield* open(opened, "Profile")
        yield* play.fire(named("Name"), "input", { value: "https://spam.test" })
        yield* play.fire(button("Save"), "press", tap)
        yield* play.expect(Locator.text("A name can't have a link or markup in it", { exact: false })).toExist()
        expect(calls(opened, "PATCH", "/api/settings")).toBe(0)

        yield* play.fire(named("Name"), "input", { value: "Ada" })
        yield* play.fire(named(zoneName(here)), "press", tap)
        yield* play.fire(button("Save"), "press", tap)
        yield* play.expect(Locator.text("Saved", { exact: true })).toExist()
        expect(bodies(opened, "PATCH", "/api/settings")).toEqual([{ name: "Ada", timeZone: here }])
      })
    )
  })

  it.live("saves an Anthropic key, refuses one that isn't Anthropic's, and removes it", () => {
    const server = settingsServer()
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Anthropic key")
        yield* play.fire(named("Key"), "input", { value: "not-a-key" })
        yield* play.fire(button("Save key"), "press", tap)
        yield* play.expect(Locator.text("That isn't an Anthropic API key")).toExist()

        yield* play.fire(named("Key"), "input", { value: "sk-ant-api03-secret-wxyz" })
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

  it.live("says the key is still there when it couldn't be removed, and offers it again", () => {
    const server = settingsServer()
    server.state.key = { configured: true, lastFour: "wxyz", updatedAt: null }
    let refuses = true
    const answer: Answers = (url, method, body, token) =>
      refuses && method === "DELETE" && url.pathname === "/api/keys/anthropic"
        ? new Response(null, { status: 500 })
        : server.answer(url, method, body, token)
    return inSettings({ answer }, (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Anthropic key")
        yield* play.fire(button("Remove key"), "press", tap)
        yield* play.expect(Locator.text("The key is still here. Try again.")).toExist()
        refuses = false
        yield* play.fire(button("Remove key"), "press", tap)
        yield* play.expect(button("Save key")).toExist()
        yield* play.expect(Locator.text("The key is still here. Try again.")).toBeAbsent()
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
        expect(calls(opened, "POST", "/api/sign-out")).toBe(0)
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

  it.live("signs in again before deleting, and deletes nothing until the learner asks once more", () => {
    const server = settingsServer({ signIn: "stale" })
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { device, play } = opened
        yield* open(opened, "Delete your account")
        yield* play.fire(button("Delete account"), "press", tap)
        device.answerAlert("Delete account")
        yield* play.expect(Locator.text("Deleting your account needs a sign-in from the last ten minutes.")).toExist()
        server.approve()
        yield* play.expect(button("Delete account")).toExist()
        expect(yield* bearer).toEqual(Option.some(RENEWED))
        yield* TestHost.settle
        expect(server.state.account.status).toBe("active")

        yield* play.fire(button("Delete account"), "press", tap)
        device.answerAlert("Delete account")
        yield* play.expect(button("Cancel deletion")).toExist()
        expect(server.state.account.status).toBe("deleting")
      })
    )
  })

  it.live("keeps the appearance on the phone and with the account", () =>
    inSettings(settingsServer(), (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        yield* open(opened, "Appearance")
        yield* play.fire(named("Theme"), "change", { index: 1 })
        yield* play.fire(named("Motion"), "change", { index: 1 })
        const kept = yield* Effect.flatMap(Preferences, (preferences) => preferences.get(LOOK_KEY))
        const look = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Look))(Option.getOrUndefined(kept))
        expect(look).toEqual({ theme: "dark", motion: "reduce" })
        expect(bodies(opened, "PATCH", "/api/settings").at(-1)).toEqual({
          appearance: { theme: "dark", motion: "reduce", pace: null }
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
        expect(server.state.signedIn.size).toBe(0)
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
    const answer: Answers = (url, method, body, token) => {
      const usual = () => server.answer(url, method, body, token)
      if (method !== "DELETE" || url.pathname !== "/api/grants/grant_cursor") return usual()
      tries += 1
      return tries === 1 ? Effect.promise(() => held.then(() => new Response(null, { status: 500 }))) : usual()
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

  it.live("keeps a second token's revoke working when the first one fails", () => {
    const server = settingsServer()
    const [laptop] = server.state.tokens
    server.state.tokens.push({ ...laptop, tokenId: "tok_script", name: "script" })
    const fails = Deferred.makeUnsafe<void>()
    const answer: Answers = (url, method, body, token) => {
      if (method !== "DELETE") return server.answer(url, method, body, token)
      return url.pathname === "/api/tokens/tok_laptop"
        ? Effect.as(Deferred.await(fails), new Response(null, { status: 500 }))
        : Effect.never
    }
    return inSettings({ answer }, (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        const first = Locator.make("the first Revoke", (root) => button("Revoke").all(root).slice(0, 1))
        yield* open(opened, "Access tokens")
        yield* play.fire(first, "press", tap)
        yield* play.fire(button("Revoke token"), "press", tap)
        // The first one's row can't be pressed while it's working, so this is the second's.
        yield* play.fire(first, "press", tap)
        yield* play.fire(button("Revoke token"), "press", tap)
        yield* play.expect(first).toBeAbsent()
        yield* Deferred.succeed(fails, undefined)
        yield* play.expect(first).toExist()
        yield* play.expect(Locator.text("The token wasn't revoked. Try again.")).toExist()
        yield* play.expect(button("Revoking")).toExist()
      })
    )
  })

  it.live("prepares an export and hands it to the share sheet", () =>
    inSettings(settingsServer(), (opened) =>
      Effect.gen(function* () {
        const { device, play } = opened
        yield* open(opened, "Export your data")
        yield* play.fire(button("Export"), "press", tap)
        yield* play.expect(button("Share export")).toExist()
        device.answerShare()
        yield* play.expect(Locator.text("Your export is ready, with 0 events")).toExist()
        expect(calls(opened, "GET", "/api/export")).toBe(1)
      })
    )
  )
})
