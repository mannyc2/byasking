import { TestDevice } from "@effect/ui-native/testing"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Option, Schema } from "effect"
import { Locator, TestHost } from "effect/ui/testing"
import { IosRoute, type SettingsTab } from "../src/routes.ts"
import { Look, LOOK_KEY } from "../src/services/appearance.ts"
import { Preferences } from "../src/services/storage.ts"
import { button, named, openApp, phone, tab, TOKEN } from "./support/phone.ts"
import { EMAIL, onTop, SECRET, settingsServer } from "./support/settings.ts"

type Server = ReturnType<typeof settingsServer>
type Opened = {
  readonly play: Effect.Success<typeof openApp>
  readonly device: TestDevice.TestDevice
  readonly api: ReturnType<typeof phone>["api"]
}

const tap = { x: 0, y: 0 }

/** Signed in, on Settings' list, through its tab. */
const inSettings = <A, E, R>(server: Server, body: (opened: Opened) => Effect.Effect<A, E, R>) => {
  const { api, layer } = phone({ answer: server.answer, token: TOKEN })
  return Effect.gen(function* () {
    const play = yield* openApp
    yield* play.fire(tab("Settings"), "press", tap)
    yield* play.expect(button("Profile")).toExist()
    const device = yield* TestDevice.TestDevice
    return yield* body({ play, device, api })
  }).pipe(Effect.scoped, Effect.provide(layer))
}

const top = ({ play }: Opened) => play.root.model()?.stack.at(-1)?.route

const sectionRoute = (tabName?: SettingsTab) =>
  IosRoute.Settings({ search: tabName === undefined ? {} : { tab: tabName } })

/** From the list into a section by its row. */
const open = (opened: Opened, label: string) => opened.play.fire(button(label), "press", tap)

const bodies = (opened: Opened, method: string, path: string) =>
  opened.api
    .sent(path)
    .flatMap((sent) => (sent.method === method && sent.body !== undefined ? [JSON.parse(sent.body)] : []))

const calls = (opened: Opened, method: string, path: string) =>
  opened.api.sent(path).filter((sent) => sent.method === method).length

describe("SettingsScreen", () => {
  it.live("lists the eight sections, and opens each on its own screen with Back to the list", () =>
    inSettings(settingsServer(), (opened) =>
      Effect.gen(function* () {
        const { play } = opened
        const sections: ReadonlyArray<readonly [string, SettingsTab, Locator.Locator]> = [
          ["Profile", "profile", Locator.text(EMAIL)],
          ["Connected agents", "agents", button("Revoke")],
          ["Tokens", "tokens", button("Make token")],
          ["Tutor key", "key", button("Save key")],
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

  it.live("asks in an alert before deleting: Cancel keeps the account, Delete schedules it and signs out", () => {
    const server = settingsServer()
    return inSettings(server, (opened) =>
      Effect.gen(function* () {
        const { device, play } = opened
        yield* open(opened, "Delete your account")
        yield* play.fire(button("Delete account"), "press", tap)
        device.answerAlert("Cancel")
        yield* TestHost.settle
        expect(calls(opened, "POST", "/api/account/delete")).toBe(0)
        expect(top(opened)).toEqual(sectionRoute("delete"))

        yield* play.fire(button("Delete account"), "press", tap)
        device.answerAlert("Delete account")
        yield* play.expect(tab("Settings")).toBeAbsent()
        expect(calls(opened, "POST", "/api/account/delete")).toBe(1)
        expect(calls(opened, "POST", "/auth/sign-out")).toBe(1)
        expect(server.state.account.status).toBe("deleting")
        expect(top(opened)?._tag).toBe("SignIn")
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
