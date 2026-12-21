import { afterEach, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { vi } from "vitest"
import { refused } from "./support/api.ts"
import { button, dialog, heading, link, morning, open, openApp } from "./support/app.ts"
import { exported, separatorsIn } from "./support/records.ts"

const tab = (name: string) => HtmlLocator.role("tab", { name })
const text = (words: string) => Locator.text(words, { exact: false })

/** A stand-in `<html>` and storage, to see what the Appearance tab puts on them. */
const fakePage = () => {
  const attributes = new Map<string, string>()
  const stored = new Map<string, string>()
  const saved: Array<{ readonly href: string; readonly download: string }> = []
  vi.stubGlobal("document", {
    documentElement: {
      setAttribute: (name: string, value: string) => void attributes.set(name, value),
      removeAttribute: (name: string) => void attributes.delete(name)
    },
    // The export's file is saved through a link pressed off the page.
    createElement: () => {
      const link = {
        href: "",
        download: "",
        click: () => void saved.push({ href: link.href, download: link.download })
      }
      return link
    }
  })
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value)
  })
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:https://tutor.test/export")
  return { attributes, stored, saved }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe("Settings", () => {
  it.effect("opens on the profile, with the address and the zone the learner's days follow", () => {
    const { layer } = open("/settings")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Settings")).toExist()
      yield* play.expect(tab("Profile")).toHaveAttributes({ "aria-selected": "true" })
      yield* play.expect(text("ada@example.com")).toExist()
      yield* play.expect(text("Athens time")).toExist()
      expect(play.root.head().title).toBe("Profile settings in Socratic tutor")
      expect(separatorsIn(play.root.text())).toEqual([])
      // Until the server keeps settings, saving says so.
      yield* play.type(HtmlLocator.label("Name"), "Ada")
      yield* play.click(button("Save"))
      yield* play.expect(text("Your profile can't be changed here yet.")).toExist()
    }).pipe(Effect.provide(layer))
  })

  it.effect("moves between tabs, with the tab in the address", () => {
    const { layer } = open("/settings?tab=agents")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(tab("Connected agents")).toHaveAttributes({ "aria-selected": "true" })
      // Before the server lists grants, the agents it knows of show.
      yield* play.expect(text("Claude Code")).toExist()
      yield* play.click(tab("Tokens"))
      yield* play.expect(tab("Tokens")).toHaveAttributes({ "aria-selected": "true" })
      yield* play.expect(text("Tokens can't be changed here yet.")).toExist()
      yield* play.click(tab("Tutor key"))
      yield* play.expect(text("Your tutor key can't be changed here yet.")).toExist()
      yield* play.click(tab("Nudges"))
      yield* play.expect(text("Nudges can't be changed here yet.")).toExist()
      // A server with no billing yet says so, and points at the key the tutor runs on meanwhile.
      yield* play.click(tab("Plan & billing"))
      yield* play.expect(tab("Plan & billing")).toHaveAttributes({ "aria-selected": "true" })
      yield* play.expect(text("Plans aren't open on this server yet.")).toExist()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it.effect("shows a theme at once, and keeps it for the next visit", () => {
    const page = fakePage()
    const { layer } = open("/settings?tab=appearance")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(HtmlLocator.role("radio", { name: "Light" })).toHaveAttributes({ "aria-checked": "true" })
      yield* play.click(HtmlLocator.role("radio", { name: "Dark" }))
      expect(page.attributes.get("data-theme")).toBe("dark")
      expect(JSON.parse(page.stored.get("tutor:appearance") ?? "{}")).toMatchObject({ theme: "dark" })
    }).pipe(Effect.provide(layer))
  })

  it.effect("exports every event as a file, and saves it again from its link", () => {
    const page = fakePage()
    const { api, layer } = open("/settings?tab=export", { answers: { "/api/export": () => Response.json(exported) } })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Prepare an export"))
      yield* play.expect(link("Download export")).toHaveAttributes({ href: "blob:https://tutor.test/export" })
      expect(api.count("/api/export")).toBe(1)
      expect(page.saved).toEqual([{ href: "blob:https://tutor.test/export", download: "socratic-tutor-export.json" }])
      yield* play.click(link("Download export"))
      expect(page.saved).toHaveLength(2)
    }).pipe(Effect.provide(layer))
  })

  it.effect("saves the server's own export when it has one, and asks for a fresh sign-in when it wants one", () => {
    const page = fakePage()
    const file = JSON.stringify({ exportedAt: "2026-12-19T09:00:00.000Z", learner: {}, events: [] })
    const answers: Record<string, () => Response> = { "/api/account/export.json": () => new Response(file) }
    const { api, layer } = open("/settings?tab=export", { answers })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Prepare an export"))
      yield* play.expect(link("Download export")).toExist()
      expect(api.count("/api/account/export.json")).toBe(1)
      // The server's file is the whole of it, so the events aren't read again here.
      expect(api.count("/api/export")).toBe(0)
      expect(page.saved).toHaveLength(1)

      answers["/api/account/export.json"] = () =>
        Response.json({ error: "step_up_required", reason: "manage", maxAgeSeconds: 600 }, { status: 403 })
      const stale = yield* openApp
      yield* stale.click(button("Prepare an export"))
      yield* stale.expect(text("Exporting needs a sign-in from the last ten minutes.")).toExist()
      yield* stale.expect(link("Sign in again")).toHaveAttributes({
        href: "/sign-in?return_to=%2Fsettings%3Ftab%3Dexport",
        rel: "external"
      })
      yield* stale.expect(HtmlLocator.role("alert")).toBeAbsent()
      expect(separatorsIn(stale.root.text())).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it.effect("asks before deleting the account, and asks for a fresh sign-in when the server wants one", () => {
    const { api, layer } = open("/settings?tab=delete", {
      answers: {
        "/api/account/status": () => Response.json({ deletion: null }),
        "/api/account/delete": () => refused(403)
      }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Delete account"))
      yield* play.expect(dialog("Delete your account?")).toExist()
      yield* play.click(Locator.inside(dialog("Delete your account?"), button("Delete account")))
      expect(api.count("/api/account/delete")).toBe(1)
      // The link goes to the sign-in page, which brings the learner back to this tab.
      yield* play.expect(button("Send link")).toExist()
    }).pipe(Effect.provide(layer))
  })
})
