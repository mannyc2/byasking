import { describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { deviceReturn, refusedWords } from "../src/pages/Device.ts"
import { stepUp } from "./support/api.ts"
import { button, heading, link, morning, open, openApp } from "./support/app.ts"
import { separatorsIn } from "./support/records.ts"

/** One slot of the code, by its place: the field has a box for each character. */
const slot = (n: number) => HtmlLocator.label(`Code ${n} of 8`)
const device = "/api/devices/WDJB-MJHT"
const approve = `${device}/approve`

describe("the device page", () => {
  it.effect("finds the code from the server's link, says what the device asks for, and lets it in", () => {
    const scopes = { scopes: ["tutor:read", "tutor:write"] }
    const { api, layer } = open("/device?code=WDJB-MJHT", {
      answers: { [device]: () => Response.json(scopes), [approve]: () => Response.json(scopes) }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Sign in a device")).toExist()
      expect(play.root.head().title).toBe("Sign in a device in Socratic tutor")
      yield* play.expect(slot(1)).toHaveValue("W")
      yield* play.expect(slot(8)).toHaveValue("T")
      yield* play.click(button("Continue"))
      yield* play.expect(heading("Let this device in?")).toExist()
      yield* play.expect(Locator.text("Record checks and sessions")).toExist()
      yield* play.expect(Locator.text("Manage your account", { exact: false })).toBeAbsent()
      // Nothing is let in until the learner says so.
      expect(api.count(approve)).toBe(0)
      yield* play.click(button("Let it in"))
      expect(api.requests.filter(({ path }) => path === approve).map(({ method }) => method)).toEqual(["POST"])
      yield* play.expect(heading("The other device is signed in")).toExist()
      yield* play.expect(Locator.text("It signs in by itself within a few seconds.", { exact: false })).toExist()
      // Nothing is left to type once it's in.
      yield* play.expect(button("Continue")).toBeAbsent()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it.effect("wants a fresh sign-in before it lets in a device that manages the account", () => {
    const { layer } = open("/device?code=WDJB-MJHT", {
      answers: {
        [device]: () => Response.json({ scopes: ["tutor:read", "tutor:write", "tutor:manage"] }),
        [approve]: () => stepUp("manage")
      }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Continue"))
      yield* play.expect(Locator.text("Manage your account, delete courses and export data")).toExist()
      yield* play.click(button("Let it in"))
      yield* play
        .expect(HtmlLocator.role("alert"))
        .toHaveText(
          "Sign in again first. This device asks to manage your account, which needs a sign-in from the last ten minutes."
        )
      yield* play
        .expect(Locator.inside(HtmlLocator.role("alert"), link("Sign in")))
        .toHaveAttributes({ href: "/sign-in?return_to=%2Fdevice%3Fuser_code%3DWDJB-MJHT", rel: "external" })
    }).pipe(Effect.provide(layer))
  })

  it.effect("lets nothing in when the learner says not now", () => {
    const { api, layer } = open("/device?code=WDJB-MJHT", {
      answers: { [device]: () => Response.json({ scopes: ["tutor:read"] }) }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Continue"))
      yield* play.click(button("Not now"))
      yield* play.expect(slot(1)).toHaveValue("")
      expect(api.count(approve)).toBe(0)
    }).pipe(Effect.provide(layer))
  })

  it.effect("takes a typed code, and says when the server has no such code waiting", () => {
    const { api, layer } = open("/device", {
      answers: { [device]: () => Response.json({ _tag: "UnknownDeviceCode" }, { status: 404 }) }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(slot(1)).toHaveValue("")
      yield* play.expect(button("Continue")).toHaveAttributes({ "aria-disabled": "true" })
      yield* play.type(slot(1), "wdjbmjht")
      yield* play.click(button("Continue"))
      expect(api.count(device)).toBe(1)
      yield* play.expect(Locator.text(refusedWords(404), { exact: false })).toExist()
      yield* play.expect(heading("Sign in a device")).toExist()
    }).pipe(Effect.provide(layer))
  })

  it.effect("asks a signed-out learner to sign in, and brings them back with the code", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Continue"))
      yield* play.expect(HtmlLocator.role("alert")).toHaveText("Sign in here first, then the code goes through.")
      yield* play
        .expect(Locator.inside(HtmlLocator.role("alert"), link("Sign in")))
        .toHaveAttributes({ href: "/sign-in?return_to=%2Fdevice%3Fuser_code%3DWDJB-MJHT", rel: "external" })
    }).pipe(Effect.provide(open("/device?user_code=WDJBMJHT", { email: null }).layer))
  )

  it("comes back to the page with the code as the terminal prints it", () => {
    expect(deviceReturn("")).toBe("/device")
    expect(deviceReturn("WDJBMJHT")).toBe("/device?user_code=WDJB-MJHT")
  })
})
