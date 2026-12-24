import { afterEach, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator } from "effect/ui/testing"
import { vi } from "vitest"
import { settings, stepUp } from "./support/api.ts"
import { button, dialog, heading, link, morning, open, openApp } from "./support/app.ts"
import { separatorsIn } from "./support/records.ts"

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
  it.effect("opens on the profile, with the address and the zone the learner's days follow, and saves a name", () => {
    let saved = settings
    const { api, layer } = open("/settings", {
      answers: {
        "/api/settings": (method, body) => {
          if (method === "PATCH") saved = { ...saved, ...(body as Partial<typeof settings>) }
          return Response.json(saved)
        }
      }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Settings")).toExist()
      yield* play.expect(tab("Profile")).toHaveAttributes({ "aria-selected": "true" })
      yield* play.expect(text("ada@example.com")).toExist()
      yield* play.expect(HtmlLocator.label("Time zone")).toHaveValue("Europe/Athens")
      expect(play.root.head().title).toBe("Profile settings in Socratic tutor")
      expect(separatorsIn(play.root.text())).toEqual([])
      const changes = () => api.requests.filter(({ method }) => method === "PATCH").map(({ body }) => body)
      yield* play.type(HtmlLocator.label("Name"), "see www.example.com")
      yield* play.click(button("Save"))
      yield* play.expect(text("A name can't have a link or markup in it")).toExist()
      expect(changes()).toEqual([])
      yield* play.type(HtmlLocator.label("Name"), " Ada ")
      yield* play.click(button("Save"))
      yield* play.expect(HtmlLocator.label("Name")).toHaveValue("Ada")
      yield* play.type(HtmlLocator.label("Name"), "")
      yield* play.click(button("Save"))
      yield* play.expect(text("Saved")).toExist()
      // Only what changed is sent, and an emptied name takes the name away.
      expect(changes()).toEqual([{ name: "Ada" }, { name: null }])
      // The time zone is a field of the same form, saved by the same button.
      yield* play.change(HtmlLocator.label("Time zone"), "Asia/Tokyo")
      yield* play.click(button("Save"))
      expect(changes().at(-1)).toEqual({ timeZone: "Asia/Tokyo" })
      yield* play.expect(text("This device is on")).toExist()
    }).pipe(Effect.provide(layer))
  })

  it.effect("moves between tabs, with the tab in the address", () => {
    const { api, layer } = open("/settings?tab=connections", {
      answers: {
        "/api/grants": () =>
          Response.json({
            grants: [
              { grantId: "g1", agent: "claude_code", host: "claude.ai", scopes: ["tutor:read"], lastUsedAt: null }
            ]
          }),
        "/api/tokens": () => Response.json({ tokens: [] }),
        "/api/keys/anthropic": () => Response.json({ configured: false, lastFour: null, updatedAt: null }),
        "/api/settings": () => Response.json(settings)
      }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(tab("Connections")).toHaveAttributes({ "aria-selected": "true" })
      // Agents, tokens and the key are on the one tab.
      yield* play.expect(text("Claude Code")).toExist()
      yield* play.expect(button("New token")).toExist()
      yield* play.expect(button("Add key")).toExist()
      expect(separatorsIn(play.root.text())).toEqual([])
      yield* play.click(tab("Notifications"))
      yield* play.expect(tab("Notifications")).toHaveAttributes({ "aria-selected": "true" })
      yield* play.click(HtmlLocator.role("switch", { name: /^Email me when reviews are due/ }))
      expect(api.requests.find(({ method }) => method === "PATCH")?.body).toEqual({ nudgesEnabled: true })
      // Nothing sends a notification to a phone, so there's no choosing one.
      yield* play.expect(HtmlLocator.role("radio", { name: /./ })).toBeAbsent()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  const minted = {
    tokenId: "t1",
    name: "laptop",
    agent: "other",
    prefix: "tut_",
    lastFour: "wxyz",
    scopes: ["tutor:read"],
    createdAt: "2026-12-19T09:00:00.000Z",
    expiresAt: "2027-03-19T09:00:00.000Z",
    lastUsedAt: null
  }

  it.effect("makes a token that can do what was picked and no more, and shows its secret once", () => {
    let tokens: ReadonlyArray<typeof minted> = []
    let stale = true
    let refuse = false
    const { api, layer } = open("/settings?tab=connections", {
      answers: {
        "/api/grants": () => Response.json({ grants: [] }),
        "/api/keys/anthropic": () => Response.json({ configured: false, lastFour: null, updatedAt: null }),
        "/api/tokens": (method) => {
          if (method !== "POST") return Response.json({ tokens })
          if (stale) return stepUp("token")
          tokens = [minted]
          return Response.json({ ...minted, token: "tut_secret_wxyz" }, { status: 201 })
        },
        // Someone revoked it elsewhere in the meantime.
        "/api/tokens/t1": () => {
          if (refuse) return Response.json({}, { status: 500 })
          tokens = []
          return Response.json({ _tag: "UnknownToken", tokenId: "t1" }, { status: 404 })
        }
      }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      const form = dialog("New access token")
      const make = Effect.gen(function* () {
        yield* play.click(button("New token"))
        yield* play.type(Locator.inside(form, HtmlLocator.label("Name")), "laptop")
        yield* play.click(Locator.inside(form, button("Make token")))
      })
      yield* make
      yield* play.expect(text("Making a token needs a sign-in from the last ten minutes.")).toExist()
      yield* play
        .expect(Locator.inside(form, link("Sign in again")))
        .toHaveAttributes({ href: "/sign-in?return_to=%2Fsettings%3Ftab%3Dconnections", rel: "external" })
      yield* play.click(Locator.inside(form, button("Cancel")))
      stale = false
      yield* make
      expect(api.requests.filter(({ method }) => method === "POST").at(-1)?.body).toEqual({
        name: "laptop",
        scopes: ["tutor:read"]
      })
      yield* play.expect(text("tut_secret_wxyz")).toExist()
      yield* play.expect(HtmlLocator.role("group", { name: "Your new token, laptop" })).toExist()
      yield* play.click(button("Done"))
      yield* play.expect(text("tut_secret_wxyz")).toBeAbsent()
      yield* play.expect(text("Ends in wxyz")).toExist()
      refuse = true
      yield* play.click(button("Revoke"))
      yield* play.click(button("Revoke token"))
      // What went wrong is said in the dialog, which stays for another try.
      const asking = dialog('Revoke "laptop"?')
      yield* play.expect(Locator.inside(asking, text("The token wasn't revoked. Try again."))).toExist()
      refuse = false
      yield* play.click(button("Revoke token"))
      yield* play.expect(text("Ends in wxyz")).toBeAbsent()
      yield* play.expect(text("The token wasn't revoked")).toBeAbsent()
    }).pipe(Effect.provide(layer))
  })

  it.effect("takes an Anthropic key in a dialog, keeps only its ending, and asks before removing it", () => {
    let ending: string | null = null
    const { api, layer } = open("/settings?tab=connections", {
      answers: {
        "/api/grants": () => Response.json({ grants: [] }),
        "/api/tokens": () => Response.json({ tokens: [] }),
        "/api/keys/anthropic": (method) => {
          if (method === "DELETE") {
            ending = null
            return new Response(null, { status: 204 })
          }
          if (method !== "GET") ending = "4f2a"
          return Response.json({ configured: ending !== null, lastFour: ending, updatedAt: null })
        }
      }
    })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Add key"))
      const form = dialog("Add your Anthropic key")
      yield* play.expect(Locator.inside(form, text("only its last four characters are ever shown"))).toExist()
      yield* play.type(Locator.inside(form, HtmlLocator.label("Key")), "sk-ant-secret-4f2a")
      yield* play.click(Locator.inside(form, button("Save key")))
      yield* play.expect(form).toBeAbsent()
      yield* play.expect(text("Ends in 4f2a")).toExist()
      expect(play.root.text()).not.toContain("sk-ant-secret")
      yield* play.click(button("Remove"))
      expect(api.requests.some(({ method }) => method === "DELETE")).toBe(false)
      yield* play.click(Locator.inside(dialog("Remove your Anthropic key?"), button("Remove key")))
      yield* play.expect(button("Add key")).toExist()
      yield* play.expect(text("Ends in 4f2a")).toBeAbsent()
    }).pipe(Effect.provide(layer))
  })

  it.effect("shows a theme and motion at once, and keeps them for the next visit", () => {
    const page = fakePage()
    page.stored.set("tutor:appearance", JSON.stringify({ theme: "light", wpm: 400, motion: "device" }))
    const { layer } = open("/settings?tab=appearance")
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(HtmlLocator.role("radio", { name: "Light" })).toHaveAttributes({ "aria-checked": "true" })
      yield* play.click(HtmlLocator.role("radio", { name: "Dark" }))
      expect(page.attributes.get("data-theme")).toBe("dark")
      yield* play.click(HtmlLocator.role("radio", { name: "Reduced" }))
      expect(page.attributes.get("data-motion")).toBe("reduce")
      // The pace an older version kept here is gone from what's saved.
      expect(JSON.parse(page.stored.get("tutor:appearance") ?? "{}")).toEqual({ theme: "dark", motion: "reduce" })
    }).pipe(Effect.provide(layer))
  })

  it.effect("saves the export on one press, and asks for a fresh sign-in when the server wants one", () => {
    const page = fakePage()
    const file = JSON.stringify({ exportedAt: "2026-12-19T09:00:00.000Z", learner: {}, events: [] })
    const answers: Record<string, () => Response> = {
      "/api/account/status": () => Response.json({ status: "active", deleteAfter: null }),
      "/api/account/export.json": () => new Response(file)
    }
    const { api, layer } = open("/settings?tab=data", { answers })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Export"))
      yield* play.expect(text("Saved as socratic-tutor-export.json.")).toExist()
      expect(api.count("/api/account/export.json")).toBe(1)
      expect(page.saved).toEqual([{ href: "blob:https://tutor.test/export", download: "socratic-tutor-export.json" }])

      answers["/api/account/export.json"] = () => stepUp("manage")
      const stale = yield* openApp
      yield* stale.click(button("Export"))
      yield* stale.expect(text("Exporting needs a sign-in from the last ten minutes.")).toExist()
      yield* stale.expect(link("Sign in again")).toHaveAttributes({
        href: "/sign-in?return_to=%2Fsettings%3Ftab%3Ddata",
        rel: "external"
      })
      yield* stale.expect(HtmlLocator.role("alert")).toBeAbsent()
      expect(separatorsIn(stale.root.text())).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it.effect("asks before deleting the account, wants a fresh sign-in for it, and can undo it", () => {
    let account: { readonly status: string; readonly deleteAfter: string | null } = {
      status: "active",
      deleteAfter: null
    }
    let stale = true
    const { api, layer } = open("/settings?tab=data", {
      answers: {
        "/api/account/status": () => Response.json(account),
        "/api/account/delete": () => {
          if (stale) return stepUp("delete")
          account = { status: "deleting", deleteAfter: "2027-01-18T09:00:00.000Z" }
          return Response.json(account)
        },
        "/api/account/delete/undo": () => {
          account = { status: "active", deleteAfter: null }
          return Response.json(account)
        }
      }
    })
    const askFor = (play: Effect.Success<typeof openApp>) =>
      Effect.gen(function* () {
        yield* play.click(button("Delete account"))
        yield* play.click(Locator.inside(dialog("Delete your account?"), button("Delete account")))
      })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* askFor(play)
      expect(api.count("/api/account/delete")).toBe(1)
      // The link goes to the sign-in page, which brings the learner back to this tab.
      yield* play.expect(button("Send link")).toExist()
      stale = false
      const back = yield* openApp
      yield* askFor(back)
      yield* back.expect(text("18 Jan")).toExist()
      yield* back.click(button("Cancel deletion"))
      expect(api.count("/api/account/delete/undo")).toBe(1)
      yield* back.expect(HtmlLocator.role("alert")).toBeAbsent()
    }).pipe(Effect.provide(layer))
  })
})
