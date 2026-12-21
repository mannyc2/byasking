// @effect-diagnostics unstableApiUsage:off -- Effect's command line is still marked unstable
import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, Effect, Fiber, Layer } from "effect"
import { TestClock, TestConsole } from "effect/testing"
import { CredentialStore } from "../src/auth.ts"
import { columns, Launcher, runArgs } from "../src/commands.ts"
import { ApiLive } from "../src/layers.ts"
import { ORIGIN, platform, signedIn, TOKEN } from "./support/app.ts"
import { type Answer, fakeTutor, refused } from "./support/tutor.ts"
import * as wire from "./support/wire.ts"

const MORNING = Date.parse("2026-12-19T10:20:00Z")

/** The command line over a server in memory, and the addresses it opened the app at. */
const shell = (answers: Record<string, Answer> = {}, files: Readonly<Record<string, string>> = signedIn) => {
  const tutor = fakeTutor(answers)
  const opened: Array<string> = []
  const themes: Array<string | undefined> = []
  const layer = Layer.merge(
    ApiLive,
    Layer.succeed(Launcher, {
      open: (url, theme) =>
        Effect.sync(() => {
          opened.push(url)
          themes.push(theme)
        })
    })
  ).pipe(
    Layer.provideMerge(platform(tutor, files)),
    Layer.provideMerge(NodeServices.layer),
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown({})))
  )
  return { tutor, opened, themes, layer }
}

const output = Effect.map(TestConsole.logLines, (lines) => lines.map(String).join("\n"))

describe("byasking", () => {
  it.effect("opens the app on Today, or on signing in", () => {
    const here = shell()
    const nobody = shell({}, {})
    return Effect.gen(function* () {
      yield* runArgs([]).pipe(Effect.provide(here.layer))
      yield* runArgs([]).pipe(Effect.provide(nobody.layer))
      expect([here.opened, nobody.opened]).toEqual([["/"], ["/login"]])
    })
  })

  it.effect("opens in the theme --theme asks for, and in the kept one without it", () => {
    const { layer, themes } = shell()
    return Effect.gen(function* () {
      yield* runArgs(["--theme", "dark"])
      yield* runArgs(["start", "meno", "--theme", "system"])
      yield* runArgs([])
      expect(themes).toEqual(["dark", "system", undefined])
      expect(yield* Effect.flip(runArgs(["--theme", "sepia"]))).toBeDefined()
    }).pipe(Effect.provide(layer))
  })

  it.effect("status says who is signed in and what waits, and never the token", () => {
    const { layer } = shell()
    return Effect.gen(function* () {
      yield* runArgs(["status"])
      const said = yield* output
      expect(said).toMatch(/Server +https:\/\/tutor\.test/)
      expect(said).toMatch(/Signed in as +ada@example\.com/)
      expect(said).toMatch(/Due now +1/)
      expect(said).toMatch(/Agents +Claude Code/)
      expect(said).not.toContain("stp_")
    }).pipe(Effect.provide(layer))
  })

  it.effect("says what to do when nobody is signed in, without asking the server", () => {
    const { layer, tutor } = shell({}, {})
    return Effect.gen(function* () {
      for (const command of ["status", "due", "courses"]) {
        expect((yield* Effect.flip(runArgs([command]))).message).toBe("You're not signed in. Run byasking login.")
      }
      expect(tutor.asked).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it.effect("says so when the sign-in has stopped working", () => {
    const { layer } = shell({ "GET /api/courses": () => refused(401) })
    return Effect.gen(function* () {
      expect((yield* Effect.flip(runArgs(["courses"]))).message).toContain("didn't accept this sign-in")
    }).pipe(Effect.provide(layer))
  })

  it.effect("due lists the reviews in columns, or as JSON", () => {
    const { layer } = shell()
    return Effect.gen(function* () {
      yield* TestClock.setTime(MORNING)
      yield* runArgs(["due"])
      expect(yield* output).toMatch(/^Skill +Course +Level +Review\nMeno's paradox +Plato's Meno +2 +Overdue$/)
      yield* runArgs(["due", "--json"])
      const lines = yield* TestConsole.logLines
      expect(JSON.parse(String(lines.at(-1)))).toMatchObject({ dueNow: [{ courseId: "meno", skillId: "paradox" }] })
    }).pipe(Effect.provide(layer))
  })

  it.effect("due says when there's nothing", () => {
    const { layer } = shell({ "GET /api/reviews/due": () => ({ dueNow: [], dueLaterToday: [], nextDueAt: null }) })
    return Effect.gen(function* () {
      yield* runArgs(["due"])
      expect(yield* output).toBe("Nothing is due today.")
    }).pipe(Effect.provide(layer))
  })

  it.effect("courses gives each course's id, which start takes", () => {
    const { layer, opened } = shell()
    return Effect.gen(function* () {
      yield* runArgs(["courses"])
      expect(yield* output).toMatch(/Plato's Meno +meno +3 +1 +Meno's paradox/)
      yield* runArgs(["start", "meno"])
      expect(opened).toEqual(["/sessions/meno"])
      expect((yield* Effect.flip(runArgs(["start", "nope"]))).message).toContain("no course with the id nope")
      expect(opened).toHaveLength(1)
    }).pipe(Effect.provide(layer))
  })
})

describe("byasking login", () => {
  const kept = Effect.flatMap(CredentialStore, ({ get }) => get)

  it.effect("keeps a token that works", () => {
    const { layer, tutor } = shell({}, {})
    return Effect.gen(function* () {
      yield* runArgs(["login", "--token", TOKEN])
      expect((yield* kept)._tag).toBe("Some")
      expect(tutor.to("GET", "/api/me")[0]?.authorization).toBe(`Bearer ${TOKEN}`)
      const said = yield* output
      expect(said).toContain(`You're signed in to ${ORIGIN}.`)
      expect(said).not.toContain(TOKEN)
    }).pipe(Effect.provide(layer))
  })

  it.effect("doesn't keep one the server refuses, and keeps one it couldn't try", () => {
    const bad = shell({ "GET /api/me": () => refused(401) }, {})
    const away = shell({ "GET /api/me": () => refused(503) }, {})
    return Effect.gen(function* () {
      const failed = yield* Effect.flip(runArgs(["login", "--token", TOKEN])).pipe(
        Effect.tap(() => Effect.map(kept, (token) => expect(token._tag).toBe("None"))),
        Effect.provide(bad.layer)
      )
      expect(failed.message).toContain("isn't kept")
      yield* runArgs(["login", "--token", TOKEN]).pipe(
        Effect.andThen(Effect.map(kept, (token) => expect(token._tag).toBe("Some"))),
        Effect.provide(away.layer)
      )
      expect(yield* output).toContain("hasn't been tried yet")
    })
  })

  it.effect("shows the code and where to enter it, then waits", () => {
    const { layer } = shell({ "POST /oauth/device/token": () => ({ access_token: TOKEN }) }, {})
    return Effect.gen(function* () {
      const waiting = yield* Effect.forkChild(runArgs(["login"]))
      yield* TestClock.adjust("1 second")
      const shown = yield* output
      expect(shown).toContain(wire.deviceCode.verification_uri)
      expect(shown).toContain("WDJB-MJHT")
      expect(shown).not.toContain("device-secret")
      expect((yield* kept)._tag).toBe("None")
      yield* TestClock.adjust("5 seconds")
      yield* Fiber.join(waiting)
      expect((yield* kept)._tag).toBe("Some")
    }).pipe(Effect.provide(layer))
  })

  it.effect("logout forgets it", () => {
    const { layer } = shell()
    return Effect.gen(function* () {
      yield* runArgs(["logout"])
      expect((yield* kept)._tag).toBe("None")
    }).pipe(Effect.provide(layer))
  })
})

describe("columns", () => {
  it("is as wide as the longest cell, with nothing after the last", () => {
    expect(
      columns([
        ["a", "bb"],
        ["ccc", ""]
      ])
    ).toBe("a    bb\nccc")
  })
})
