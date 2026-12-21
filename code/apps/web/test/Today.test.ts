import { afterEach, beforeEach, describe, expect, it } from "@effect/vitest"
import { Deferred, Effect } from "effect"
import { TestClock } from "effect/testing"
import { HtmlLocator } from "effect/ui/html/testing"
import { Locator, TestHost } from "effect/ui/testing"
import { vi } from "vitest"
import { AppRoute } from "../src/routes.ts"
import { address, courses, dueReviews, refused } from "./support/api.ts"
import { button, dialog, goTo, heading, inPage, link, morning, open, openApp } from "./support/app.ts"
import { separatorsIn } from "./support/records.ts"

const AGENTS = "/api/agents"
const connecting = dialog("Connect an agent")
const agentsAnswer = (...agents: ReadonlyArray<string>) => Response.json({ agents, address })
const nothingDue = (nextDueAt: string | null) => Response.json({ dueNow: [], dueLaterToday: [], nextDueAt })

describe("Today, signed out", () => {
  it.effect("offers to sign in, and never asks about agents again", () => {
    const { api, layer } = open("/", { email: null })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Today")).toExist()
      yield* play.expect(inPage(link("Sign in"))).toHaveAttributes({ href: "/sign-in?return_to=%2F", rel: "external" })
      yield* play.expect(HtmlLocator.role("alert")).toHaveText("Sign in to see your courses.")
      yield* TestClock.adjust("5 minutes")
      yield* play.expect(inPage(link("Sign in"))).toExist()
      expect(api.count(AGENTS)).toBe(1)
    }).pipe(Effect.provide(layer))
  })
})

describe("Today, when a read fails", () => {
  it.effect("says the courses didn't load, and loads them when asked again", () => {
    const answers: Record<string, () => Response> = { "/api/courses": () => refused(503) }
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Couldn't load your courses")).toExist()
      answers["/api/courses"] = () => Response.json(courses)
      yield* play.click(button("Try again"))
      yield* play.expect(heading("2 reviews are due")).toExist()
    }).pipe(Effect.provide(open("/", { answers }).layer))
  })

  it.effect("keeps the reviews when only the agents are missing, and asks about them again on request", () => {
    const answers: Record<string, () => Response> = { [AGENTS]: () => refused(503) }
    const { api, layer } = open("/", { answers })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("2 reviews are due")).toExist()
      yield* play.expect(heading("Couldn't load your agents")).toExist()
      yield* TestClock.adjust("5 minutes")
      expect(api.count(AGENTS)).toBe(1)

      // Start asks again, and stays here for as long as nobody knows.
      yield* play.click(button("Start review"))
      expect(api.count(AGENTS)).toBe(2)
      yield* play.expect(heading("Today")).toExist()

      answers[AGENTS] = () => agentsAnswer()
      yield* play.click(button("Try again"))
      yield* play.expect(heading("Couldn't load your agents")).toBeAbsent()
      yield* play.expect(connecting).toBeAbsent()
      yield* play.click(button("Start review"))
      yield* play.expect(connecting).toExist()
    }).pipe(Effect.provide(layer))
  })

  it.effect("keeps the last answer up when a later read fails", () => {
    const answers: Record<string, () => Response> = {}
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("2 reviews are due")).toExist()
      answers["/api/courses"] = answers["/api/reviews/due"] = () => refused(503)
      yield* goTo(AppRoute.Settings())
      yield* TestClock.adjust("1 minute")
      yield* goTo(AppRoute.Today())
      yield* play.expect(heading("2 reviews are due")).toExist()
    }).pipe(Effect.provide(open("/", { answers }).layer))
  })
})

describe("Today, starting a review", () => {
  it.effect("waits to hear of the agents, then goes by way of the dialog when there are none", () =>
    Effect.gen(function* () {
      const heard = yield* Deferred.make<Response>()
      const { layer } = open("/", { answers: { [AGENTS]: () => Deferred.await(heard) } })
      yield* Effect.gen(function* () {
        yield* TestClock.setTime(morning)
        const play = yield* openApp
        yield* play.click(button("Start review"))
        yield* play.expect(heading("Today")).toExist()
        yield* play.expect(Locator.text("Checking which agents are connected.")).toExist()
        yield* Deferred.succeed(heard, agentsAnswer())
        yield* play.expect(connecting).toExist()
        yield* play.expect(heading("Geometry")).toBeAbsent()
      }).pipe(Effect.provide(layer))
    })
  )

  it.effect("waits to hear of the agents, then opens the session when there is one", () =>
    Effect.gen(function* () {
      const heard = yield* Deferred.make<Response>()
      const { layer } = open("/", { answers: { [AGENTS]: () => Deferred.await(heard) } })
      yield* Effect.gen(function* () {
        yield* TestClock.setTime(morning)
        const play = yield* openApp
        yield* play.click(button("Start review"))
        yield* Deferred.succeed(heard, agentsAnswer("cursor"))
        yield* play.expect(Locator.text("Cursor is teaching this course.")).toExist()
      }).pipe(Effect.provide(layer))
    })
  )

  it.effect("asks every ten seconds with the dialog open, until an agent has come", () => {
    const agents: Array<string> = []
    const { api, layer } = open("/", { agents })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* TestClock.adjust("1 minute")
      // Nobody is waiting for an agent yet.
      expect(api.count(AGENTS)).toBe(1)
      yield* play.click(button("Start review"))
      yield* play.expect(connecting).toExist()
      yield* play.expect(Locator.text("claude mcp add --transport http tutor https://tutor.test/mcp")).toExist()
      const asked = api.count(AGENTS)
      yield* TestClock.adjust("10 seconds")
      expect(api.count(AGENTS)).toBe(asked + 1)
      agents.push("claude_code")
      yield* TestClock.adjust("10 seconds")
      yield* play.expect(dialog("Claude Code is connected")).toExist()
      yield* TestClock.adjust("1 minute")
      expect(api.count(AGENTS)).toBe(asked + 2)
      yield* play.click(button("Open the session"))
      yield* play.expect(Locator.text("Cursor is teaching this course.")).toExist()
    }).pipe(Effect.provide(layer))
  })

  it.effect("keeps the dialog through a failed answer, and stops asking until something changes", () => {
    const answers: Record<string, () => Response> = { [AGENTS]: () => agentsAnswer() }
    const { api, layer } = open("/", { answers })
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.click(button("Start review"))
      yield* play.expect(connecting).toExist()
      answers[AGENTS] = () => refused(503)
      yield* TestClock.adjust("10 seconds")
      yield* play.expect(connecting).toExist()
      const asked = api.count(AGENTS)
      yield* TestClock.adjust("2 minutes")
      expect(api.count(AGENTS)).toBe(asked)
      yield* play.expect(connecting).toExist()
    }).pipe(Effect.provide(layer))
  })
})

describe("Today, with no course yet", () => {
  const none = { "/api/courses": () => Response.json({ courses: [] }), "/api/reviews/due": () => nothingDue(null) }

  it.effect("says nothing of agents until it knows whether one is connected", () =>
    Effect.gen(function* () {
      const heard = yield* Deferred.make<Response>()
      const { layer } = open("/", { answers: { ...none, [AGENTS]: () => Deferred.await(heard) } })
      yield* Effect.gen(function* () {
        yield* TestClock.setTime(morning)
        const play = yield* openApp
        yield* play.expect(Locator.text("Loading your courses.")).toExist()
        yield* play.expect(heading("Start your first course")).toBeAbsent()
        yield* Deferred.succeed(heard, agentsAnswer())
        yield* play.expect(heading("Start your first course")).toExist()
        yield* play.click(button("Connect an agent"))
        yield* play.expect(connecting).toExist()
      }).pipe(Effect.provide(layer))
    })
  )

  it.effect("says the agents didn't load, instead of guessing that one is connected", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Couldn't load your agents")).toExist()
      yield* play.expect(heading("Start your first course")).toBeAbsent()
    }).pipe(Effect.provide(open("/", { answers: { ...none, [AGENTS]: () => refused(500) } }).layer))
  )
})

describe("Today's desk and courses", () => {
  it.effect("puts what's due now and what comes due later today on two tabs, and lists the courses as a roster", () => {
    const later = {
      courseId: "logic",
      skillId: "validity",
      name: "Validity",
      level: 0,
      dueAt: "2026-12-19T15:00:00.000Z"
    }
    const answers = { "/api/reviews/due": () => Response.json({ ...dueReviews, dueLaterToday: [later] }) }
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      const tab = (name: string) => HtmlLocator.role("tab", { name })
      yield* play.expect(tab("Due now")).toHaveAttributes({ "aria-selected": "true" })
      yield* play.expect(HtmlLocator.role("list", { name: "The oldest reviews due" })).toExist()
      yield* play.expect(Locator.text("First up is Area, in Geometry.")).toExist()
      yield* play.click(tab("Later today"))
      yield* play.expect(HtmlLocator.role("list", { name: "Reviews due later today" })).toExist()
      yield* play.expect(Locator.text("17:00")).toExist()

      const roster = HtmlLocator.role("list", { name: "Your courses" })
      yield* play.expect(Locator.inside(roster, link("Map of Logic"))).toHaveAttributes({ href: "/courses/logic" })
      yield* play
        .expect(Locator.inside(roster, link("Review Geometry")))
        .toHaveAttributes({ href: "/sessions/geometry" })
      yield* play.expect(Locator.inside(roster, Locator.text("2 skills"))).toExist()
      expect(separatorsIn(play.root.text())).toEqual([])
    }).pipe(Effect.provide(open("/", { answers }).layer))
  })
})

describe("Today, as time passes", () => {
  it.effect("says when nothing is due, and notices by itself when something is", () => {
    const answers: Record<string, () => Response> = {
      "/api/reviews/due": () => nothingDue("2026-12-19T09:30:00.000Z"),
      "/api/courses": () => Response.json({ courses: courses.courses.map((course) => ({ ...course, due: 0 })) })
    }
    return Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* play.expect(heading("Nothing is due")).toExist()
      yield* play.expect(Locator.text("Your next review is later today.")).toExist()
      yield* TestClock.adjust("29 minutes")
      yield* play.expect(heading("Nothing is due")).toExist()
      answers["/api/reviews/due"] = () => Response.json(dueReviews)
      answers["/api/courses"] = () => Response.json(courses)
      yield* TestClock.adjust("1 minute")
      yield* play.expect(heading("2 reviews are due")).toExist()
    }).pipe(Effect.provide(open("/", { answers }).layer))
  })

  it.effect("shows what it knows at once when the learner comes back to it", () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(morning)
      const play = yield* openApp
      yield* goTo(AppRoute.Settings())
      yield* play.expect(heading("Settings")).toExist()
      const { host } = yield* TestHost.TestHost
      const seen: Array<string> = []
      const stop = host.onCommit(() => seen.push(play.root.text()))
      yield* goTo(AppRoute.Today())
      yield* play.expect(heading("2 reviews are due")).toExist()
      stop()
      expect(seen.length).toBeGreaterThan(0)
      expect(seen.filter((text) => text.includes("Loading your courses."))).toEqual([])
    }).pipe(Effect.provide(open("/").layer))
  )
})

describe("Today, copying how to connect", () => {
  const copied: Array<string> = []
  beforeEach(() => {
    copied.length = 0
    vi.stubGlobal("navigator", { clipboard: { writeText: async (text: string) => void copied.push(text) } })
  })
  afterEach(() => void vi.unstubAllGlobals())

  const atDialog = Effect.gen(function* () {
    yield* TestClock.setTime(morning)
    const play = yield* openApp
    yield* play.click(button("Start review"))
    yield* play.expect(connecting).toExist()
    return play
  })

  it.effect("says Copied for two seconds after the last copy, whatever came before it", () =>
    Effect.gen(function* () {
      const play = yield* atDialog
      yield* play.click(button("Copy"))
      yield* play.expect(button("Copied")).toExist()
      yield* TestClock.adjust("1500 millis")
      // The second copy starts its own two seconds, so the first one's end doesn't clear it.
      yield* play.click(button("Copied"))
      yield* TestClock.adjust("1 second")
      yield* play.expect(button("Copied")).toExist()
      yield* TestClock.adjust("1 second")
      yield* play.expect(button("Copy")).toExist()
      expect(copied).toEqual(Array.from({ length: 2 }, () => `claude mcp add --transport http tutor ${address}`))
    }).pipe(Effect.provide(open("/", { agents: [] }).layer))
  )

  it.effect("goes back to Copy for another way in, and gives that one its own two seconds", () =>
    Effect.gen(function* () {
      const play = yield* atDialog
      yield* play.click(button("Copy"))
      yield* TestClock.adjust("1500 millis")
      yield* play.click(HtmlLocator.role("radio", { name: "Another" }))
      yield* play.expect(button("Copy")).toExist()
      yield* play.click(button("Copy"))
      yield* TestClock.adjust("1 second")
      yield* play.expect(button("Copied")).toExist()
      expect(copied.at(-1)).toBe(address)
      yield* TestClock.adjust("1 second")
      yield* play.expect(button("Copy")).toExist()
    }).pipe(Effect.provide(open("/", { agents: [] }).layer))
  )

  it.effect("leaves the text to select by hand when the browser blocks the clipboard", () =>
    Effect.gen(function* () {
      vi.stubGlobal("navigator", { clipboard: { writeText: () => Promise.reject(new Error("NotAllowedError")) } })
      const play = yield* atDialog
      yield* play.click(button("Copy"))
      yield* play.expect(button("Copy")).toExist()
      yield* play.expect(connecting).toExist()
    }).pipe(Effect.provide(open("/", { agents: [] }).layer))
  )
})
