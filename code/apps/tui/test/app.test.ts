import { describe, expect, it } from "@effect/vitest"
import { TestOpenTuiEvents } from "@effect/ui-opentui/testing"
import { Effect } from "effect"
import { Locator } from "effect/ui/testing"
import { at, field, open, pass, path } from "./support/app.ts"
import { type Answer, fakeTutor, refused } from "./support/tutor.ts"
import * as wire from "./support/wire.ts"

const on = (url: string, answers: Record<string, Answer> = {}) => {
  const tutor = fakeTutor(answers)
  return { tutor, layer: at(url, tutor), signedOut: at(url, tutor, {}) }
}

describe("Getting around", () => {
  it.effect("opens the next session from Today with Enter, and goes back with Escape", () =>
    Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("1 review is overdue")
      yield* play.pressKey("return")
      expect(path(play)).toEqual(["Today", "Session"])
      yield* play.pressKey("escape")
      expect(path(play)).toEqual(["Today"])
      // There's nowhere further back to go.
      yield* play.pressKey("escape")
      expect(path(play)).toEqual(["Today"])
    }).pipe(Effect.provide(on("/").layer), Effect.scoped)
  )

  it.effect("goes to each place by its number", () =>
    Effect.gen(function* () {
      const play = yield* open
      for (const key of ["2", "3", "4", "1"]) yield* play.pressKey(key)
      expect(path(play).slice(1)).toEqual(["Courses", "History", "Settings", "Today"])
      yield* play.pressKey("escape")
      expect(path(play).at(-1)).toBe("Settings")
    }).pipe(Effect.provide(on("/").layer), Effect.scoped)
  )

  it.effect("lists the keys with ?, closes the list with Escape, and quits with q", () =>
    Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("?")
      expect(play.root.text()).toContain("Search")
      expect(play.root.model()?.help).toBe(true)
      yield* play.pressKey("escape")
      expect(play.root.model()?.help).toBe(false)
      expect(path(play)).toEqual(["Courses"])
      yield* play.pressKey("q")
      const { actions } = yield* TestOpenTuiEvents.TestOpenTuiHost
      expect(actions.map(({ _tag }) => _tag)).toContain("Quit")
    }).pipe(Effect.provide(on("/courses").layer), Effect.scoped)
  )
})

describe("Today, with no course yet", () => {
  const noCourse = {
    "GET /api/courses": () => ({ courses: [] }),
    "GET /api/reviews/due": () => ({ dueNow: [], dueLaterToday: [], nextDueAt: null })
  }

  it.effect("lets the first agent in: copies the command, and asks until one has come", () => {
    const { layer, tutor } = on("/", { ...noCourse, "GET /api/agents": () => ({ ...wire.agents, agents: [] }) })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.click("Connect an agent")
      yield* play.click("Copy")
      yield* pass("1 second")
      const { clipboard } = yield* TestOpenTuiEvents.TestOpenTuiHost
      expect(clipboard.get("clipboard")).toContain("claude mcp add --transport http tutor https://tutor.example/mcp")
      expect(play.root.text()).toContain("Copied")
      tutor.answers["GET /api/agents"] = () => wire.agents
      yield* pass("10 seconds")
      expect(play.root.text()).toContain("Claude Code is connected")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })
})

describe("Courses", () => {
  it.effect("searches the shared ones, and its letters and numbers don't press anything", () => {
    const { layer, tutor } = on("/courses")
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("/")
      yield* play.expect(field("Find a course")).toBeFocused()
      yield* play.type("q1 logic")
      yield* pass("1 second")
      expect(path(play)).toEqual(["Courses"])
      expect(tutor.to("GET", "/api/catalogue").at(-1)?.search.get("query")).toBe("q1 logic")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("copies a shared course and opens it", () => {
    const { layer, tutor } = on("/courses?start=logic", {
      "GET /api/catalogue/logic": () => ({ course: wire.sharedCourse, sources: [], versions: [] }),
      "POST /api/catalogue/logic/copy": () => ({ courseId: "meno", title: "Informal logic", skills: 1, version: 2 })
    })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.click("Start course")
      yield* pass("1 second")
      expect(tutor.to("POST", "/api/catalogue/logic/copy")).toHaveLength(1)
      expect(path(play).at(-1)).toBe("Course")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("starts the learner's own from their goal while a shared link is open", () => {
    const { layer, tutor } = on("/courses?start=logic", {
      "GET /api/catalogue/logic": () => ({ course: wire.sharedCourse, sources: [], versions: [] }),
      "POST /api/courses/draft": () => ({
        title: "Greek",
        skills: [{ id: "alphabet", name: "Read the letters", prerequisites: [] }]
      }),
      "POST /api/courses": () => refused(500)
    })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("n")
      yield* play.expect(field("What do you want to learn?")).toBeFocused()
      yield* play.type("Greek")
      yield* play.fire(field("What do you want to learn?"), "enter", { value: "Greek" })
      yield* pass("1 second")
      expect(JSON.parse(tutor.to("POST", "/api/courses")[0]?.body ?? "{}")).toMatchObject({ title: "Greek" })
      expect(tutor.to("POST", "/api/catalogue/logic/copy")).toEqual([])
      // It says so once, in the form that failed.
      expect(play.root.text().split("The course didn't start.")).toHaveLength(2)
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("shows the form to someone with no course, and leaves the keyboard alone until n", () =>
    Effect.gen(function* () {
      const play = yield* open
      yield* play.expect(field("What do you want to learn?")).toBeFocused(false)
      yield* play.pressKey("n")
      yield* play.expect(field("What do you want to learn?")).toBeFocused()
    }).pipe(Effect.provide(on("/courses", { "GET /api/courses": () => ({ courses: [] }) }).layer), Effect.scoped)
  )

  it.effect("lists one of the learner's own among the shared ones too", () =>
    Effect.gen(function* () {
      const play = yield* open
      expect(play.root.all(Locator.attr("href", "/courses/meno"))).toHaveLength(2)
    }).pipe(
      Effect.provide(
        on("/courses", {
          "GET /api/catalogue": () => ({ courses: [{ ...wire.shared.courses[0], courseId: "meno" }], nextAfter: null })
        }).layer
      ),
      Effect.scoped
    )
  )

  it.effect("says so when the course it should start isn't there", () =>
    Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("Start this course")
      expect(play.root.text()).toContain("this course")
    }).pipe(Effect.provide(on("/courses?start=gone").layer), Effect.scoped)
  )

  it.effect("shows a course's skills as a map or a list with m, and starts a session with s", () =>
    Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("▼")
      yield* play.pressKey("m")
      expect(play.root.text()).not.toContain("▼")
      expect(play.root.text()).toContain("Recollection")
      yield* play.pressKey("m")
      expect(play.root.text()).toContain("▼")
      yield* play.pressKey("s")
      expect(path(play)).toEqual(["Course", "Session"])
    }).pipe(Effect.provide(on("/courses/meno").layer), Effect.scoped)
  )
})

describe("Raising a level", () => {
  const session = { "POST /api/sessions/start": () => wire.started, "POST /api/sessions/end": () => wire.ended }

  it.effect("says what's still missing when r is too early", () => {
    const { layer, tutor } = on("/courses/meno/skills/paradox", {
      ...session,
      "POST /api/levels": () =>
        refused(409, {
          _tag: "LevelChangeNotEarned",
          skillId: "paradox",
          missing: ["One correct check at level 3, without hints"],
          blocked: "checks_missing"
        })
    })
    return Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("r")
      yield* pass("1 second")
      expect(play.root.text()).toContain("One correct check at level 3, without hints")
      expect(JSON.parse(tutor.to("POST", "/api/levels")[0]?.body ?? "{}")).toMatchObject({ skillId: "paradox" })
      // The session it opened to ask is closed again.
      expect(tutor.to("POST", "/api/sessions/end")).toHaveLength(1)
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("says the level is as it was when nothing comes back", () =>
    Effect.gen(function* () {
      const play = yield* open
      yield* play.pressKey("r")
      yield* pass("1 second")
      expect(play.root.text()).toContain("the level is as it was")
    }).pipe(
      Effect.provide(on("/courses/meno/skills/paradox", { "POST /api/sessions/start": () => refused(503) }).layer),
      Effect.scoped
    )
  )
})

describe("History", () => {
  it.effect("lists two sessions of one course, each with who taught it", () => {
    const again = wire.events.events.slice(1, 2).map((record) => ({
      ...record,
      seq: 9,
      eventId: "0f0a1f6e-6a39-4c5c-9b53-0d2f3f0a0099",
      event: { ...record.event, session: "session-00" }
    }))
    const layer = on("/history", {
      "GET /api/export": () => ({ events: [...wire.events.events, ...again], nextAfterSeq: null })
    }).layer
    return Effect.gen(function* () {
      const play = yield* open
      expect(play.root.all(Locator.text("Claude Code taught", { exact: false }))).toHaveLength(2)
    }).pipe(Effect.provide(layer), Effect.scoped)
  })
})

describe("When the server can't be reached", () => {
  it.effect("says so and reads again on Retry", () => {
    const { layer, tutor } = on("/courses", { "GET /api/courses": () => refused(502) })
    return Effect.gen(function* () {
      const play = yield* open
      yield* pass("1 minute")
      expect(play.root.text()).not.toContain("Plato's Meno")
      tutor.answers["GET /api/courses"] = () => wire.courses
      yield* play.click(Locator.text("Try again", { exact: true }))
      yield* pass("1 second")
      expect(play.root.text()).toContain("Plato's Meno")
    }).pipe(Effect.provide(layer), Effect.scoped)
  })

  it.effect("points to signing in when the sign-in stopped working", () =>
    Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("didn't accept this terminal's sign-in")
      yield* play.click(Locator.text("Sign in", { exact: true }))
      expect(path(play).at(-1)).toBe("Login")
    }).pipe(Effect.provide(on("/courses", { "GET /api/courses": () => refused(401) }).layer), Effect.scoped)
  )
})

describe("Signing in", () => {
  it.effect("waits for the code to be approved, then shows Today", () => {
    const { signedOut, tutor } = on("/login")
    return Effect.gen(function* () {
      const play = yield* open
      expect(play.root.text()).toContain("WDJB-MJHT")
      yield* pass("6 seconds")
      expect(path(play)).toEqual(["Login"])
      tutor.answers["POST /oauth/device/token"] = () => ({ access_token: "stp_abcdefghijklmnopqrst" })
      yield* pass("6 seconds")
      expect(path(play).at(-1)).toBe("Today")
      expect(play.root.text()).toContain("1 review is overdue")
    }).pipe(Effect.provide(signedOut), Effect.scoped)
  })
})

describe("The words on every screen", () => {
  const separator = /\S\s+[·•|/—–-]\s+\S/u
  const lesson = {
    "GET /api/courses/meno": () => wire.taught,
    "GET /api/courses/meno/stage": () => wire.session(wire.asksWords, wire.diagram, wire.guesses)
  }
  const screens = [
    ["/"],
    ["/courses"],
    ["/courses/meno"],
    ["/courses/meno/skills/paradox"],
    ["/history"],
    ["/login"],
    ["/reader/meno/meno-text?ref=80d"],
    ["/sessions/meno"],
    ["/sessions/meno", lesson],
    ...["profile", "agents", "tokens", "key", "plan", "notifications", "appearance", "export", "delete"].map((tab) => [
      `/settings?tab=${tab}`
    ])
  ] as ReadonlyArray<readonly [string, Record<string, Answer>?]>

  it.effect.each(screens)("%s joins no values with a separator", ([url, answers]) =>
    Effect.gen(function* () {
      const play = yield* open
      const words = play.root.all(Locator.tag("text")).map((node) => Locator.textOf(node))
      expect(words.length).toBeGreaterThan(5)
      expect(words.filter((each) => separator.test(each))).toEqual([])
    }).pipe(Effect.provide(on(url, answers).layer), Effect.scoped)
  )
})
