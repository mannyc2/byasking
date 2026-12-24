// @effect-diagnostics unstableApiUsage:off -- Effect's file system is still marked unstable
import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it } from "@effect/vitest"
import { BOOKMARK_HEADER } from "@tutor/client/bookmark"
import { ConfigProvider, Effect, Exit, Fiber, FileSystem, Layer, Option, Redacted } from "effect"
import { TestClock } from "effect/testing"
import { ApiClient, asApiFailed } from "@tutor/core/client"
import { Auth, CredentialStore } from "../src/auth.ts"
import { KeptFiles, Server } from "../src/config.ts"
import { ApiLive } from "../src/layers.ts"
import { ORIGIN, platform, signedIn, TOKEN } from "./support/app.ts"
import { type Answer, fakeTutor, refused } from "./support/tutor.ts"
import * as wire from "./support/wire.ts"

const POLL = "POST /oauth/device/token"
const granted = { access_token: TOKEN, token_type: "Bearer", scope: "tutor:read tutor:write" }

/** The server's answers to the polls, one after the other, and the last one from then on. */
const polls = (...answers: ReadonlyArray<Answer>): Record<string, Answer> => {
  let at = 0
  return { [POLL]: (asked) => answers[Math.min(at++, answers.length - 1)]?.(asked) }
}
const says =
  (error: string, more: object = {}) =>
  () =>
    refused(400, { error, ...more })

const over = (
  tutor: ReturnType<typeof fakeTutor>,
  files: Readonly<Record<string, string>> = {},
  env: Record<string, string> = {}
) =>
  ApiLive.pipe(
    Layer.provideMerge(platform(tutor, files)),
    Layer.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(env)))
  )

const keptToken = Effect.flatMap(CredentialStore, ({ get }) =>
  Effect.map(get, (token) => Option.getOrUndefined(Option.map(token, Redacted.value)))
)

describe("Signing in with a device code", () => {
  it.effect("asks every interval until it's approved, and slower once it's told to", () => {
    const tutor = fakeTutor(polls(says("authorization_pending"), says("slow_down"), () => granted))
    const asked = () => tutor.to("POST", "/oauth/device/token").length
    return Effect.gen(function* () {
      const { requestCode, source, waitForApproval } = yield* Auth
      const code = yield* requestCode
      expect(code.user_code).toBe("WDJB-MJHT")
      const waiting = yield* Effect.forkChild(waitForApproval(code))

      yield* TestClock.adjust("4 seconds")
      expect(asked()).toBe(0)
      yield* TestClock.adjust("1 second")
      expect(asked()).toBe(1)
      yield* TestClock.adjust("5 seconds")
      expect(asked()).toBe(2)
      // Told to slow down, it leaves five seconds more between tries.
      yield* TestClock.adjust("9 seconds")
      expect(asked()).toBe(2)
      yield* TestClock.adjust("1 second")
      yield* Fiber.join(waiting)

      expect(asked()).toBe(3)
      expect(yield* keptToken).toBe(TOKEN)
      expect(yield* source).toBe("saved")
      const form = new URLSearchParams(tutor.to("POST", "/oauth/device/token")[0]?.body)
      expect(form.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:device_code")
      expect(form.get("device_code")).toBe("device-secret")
    }).pipe(Effect.provide(over(tutor)))
  })

  it.effect("stops when the code has expired, and keeps nothing", () => {
    const tutor = fakeTutor(polls(says("expired_token")))
    return Effect.gen(function* () {
      const { requestCode, waitForApproval } = yield* Auth
      const waiting = yield* Effect.forkChild(Effect.flip(waitForApproval(yield* requestCode)))
      yield* TestClock.adjust("1 minute")
      expect((yield* Fiber.join(waiting)).reason).toBe("expired")
      expect(tutor.to("POST", "/oauth/device/token")).toHaveLength(1)
      expect(yield* keptToken).toBeUndefined()
    }).pipe(Effect.provide(over(tutor)))
  })

  it.effect("gives up once the code's own time has passed", () => {
    const tutor = fakeTutor(polls(says("authorization_pending")))
    return Effect.gen(function* () {
      const { requestCode, waitForApproval } = yield* Auth
      const waiting = yield* Effect.forkChild(Effect.flip(waitForApproval(yield* requestCode)))
      yield* TestClock.adjust("10 minutes")
      expect((yield* Fiber.join(waiting)).reason).toBe("expired")
    }).pipe(Effect.provide(over(tutor)))
  })

  it.effect("tries again after an answer that didn't come, and stops at a no", () => {
    const tutor = fakeTutor(polls(() => new Response("gateway", { status: 502 }), says("access_denied")))
    return Effect.gen(function* () {
      const { requestCode, waitForApproval } = yield* Auth
      const waiting = yield* Effect.forkChild(Effect.flip(waitForApproval(yield* requestCode)))
      yield* TestClock.adjust("1 minute")
      expect((yield* Fiber.join(waiting)).reason).toBe("refused")
      expect(tutor.to("POST", "/oauth/device/token")).toHaveLength(2)
    }).pipe(Effect.provide(over(tutor)))
  })
})

describe("The bookmark on each call", () => {
  it.effect("is the newest one an answer came with", () => {
    const given = ["00000002-0000000a", "00000001-0000000a"]
    const tutor = fakeTutor({
      "GET /api/me": () => Response.json(wire.learner, { headers: { [BOOKMARK_HEADER]: given.shift() ?? "none" } })
    })
    return Effect.gen(function* () {
      const { open } = yield* ApiClient
      yield* Effect.repeat(asApiFailed(open.get_me()), { times: 2 })
      const newest = "00000002-0000000a"
      expect(tutor.to("GET", "/api/me").map(({ bookmark }) => bookmark)).toEqual([undefined, newest, newest])
    }).pipe(Effect.provide(over(tutor, signedIn)))
  })
})

describe("The token on each call", () => {
  it.effect("is the kept one, or the environment's before it", () => {
    const tutor = fakeTutor()
    const me = Effect.flatMap(ApiClient, ({ open }) => asApiFailed(open.get_me()))
    const other = "stp_fromtheenvironment00"
    return Effect.gen(function* () {
      yield* Effect.provide(me, over(tutor, signedIn))
      yield* Effect.provide(me, over(tutor, signedIn, { TUTOR_TOKEN: other }))
      yield* Effect.provide(me, over(tutor))
      expect(tutor.to("GET", "/api/me").map(({ authorization }) => authorization)).toEqual([
        `Bearer ${TOKEN}`,
        `Bearer ${other}`,
        undefined
      ])
    })
  })

  it.effect("never goes to a server it wasn't kept for", () => {
    const tutor = fakeTutor()
    const elsewhere = ApiLive.pipe(
      Layer.provide(Server.layerAt("https://other.test")),
      Layer.provide(platform(tutor, signedIn))
    )
    return Effect.gen(function* () {
      yield* Effect.flatMap(ApiClient, ({ open }) => asApiFailed(open.get_me()))
      expect(tutor.to("GET", "/api/me")[0]?.authorization).toBeUndefined()
    }).pipe(Effect.provide(elsewhere))
  })

  it.effect("is refused when it isn't a personal token, and forgotten on signing out", () => {
    const tutor = fakeTutor()
    return Effect.gen(function* () {
      const { signOut, useToken } = yield* Auth
      expect((yield* Effect.flip(useToken("hunter2"))).reason).toBe("bad_token")
      yield* useToken(` ${TOKEN}\n`)
      expect(yield* keptToken).toBe(TOKEN)
      yield* signOut
      expect(yield* keptToken).toBeUndefined()
    }).pipe(Effect.provide(over(tutor)))
  })

  it.effect("can't be signed out of when it comes from the environment", () =>
    Effect.gen(function* () {
      const { signOut } = yield* Auth
      expect(Exit.isFailure(yield* Effect.exit(signOut))).toBe(true)
    }).pipe(Effect.provide(over(fakeTutor(), signedIn, { TUTOR_TOKEN: TOKEN })))
  )
})

describe("The server a token goes to", () => {
  const origin = (address?: string) =>
    Effect.map(Server, (server) => server.origin).pipe(
      Effect.provide(
        Server.layer.pipe(
          Layer.provide(
            ConfigProvider.layer(ConfigProvider.fromUnknown(address === undefined ? {} : { TUTOR_URL: address }))
          )
        )
      )
    )

  it.effect("is the real one, or the one TUTOR_URL names, over HTTPS unless it's this machine", () =>
    Effect.gen(function* () {
      expect(yield* origin()).toBe("https://tutor.byasking.com")
      expect(yield* origin("https://tutor.test/settings?tab=tokens")).toBe("https://tutor.test")
      expect(yield* origin("http://localhost:8787")).toBe("http://localhost:8787")
      for (const address of ["http://tutor.test", "http://localhost.tutor.test", "ftp://tutor.test", "tutor.test"]) {
        expect((yield* Effect.flip(origin(address))).message).toContain("TUTOR_URL")
      }
    })
  )
})

describe("The file a token is kept in", () => {
  it.effect("can be read by its owner alone, even after one that anyone could read", () =>
    Effect.gen(function* () {
      const fs = yield* FileSystem.FileSystem
      const home = yield* fs.makeTempDirectoryScoped()
      const directory = `${home}/byasking`
      yield* fs.makeDirectory(directory)
      yield* fs.writeFileString(`${directory}/auth.json`, "{}", { mode: 0o644 })
      const kept = Layer.provideMerge(
        CredentialStore.layer,
        Layer.merge(KeptFiles.layerIn(directory), Server.layerAt(ORIGIN))
      )
      yield* Effect.gen(function* () {
        const { set } = yield* CredentialStore
        yield* set(Redacted.make(TOKEN))
        expect(yield* keptToken).toBe(TOKEN)
      }).pipe(Effect.provide(kept))
      const { mode } = yield* fs.stat(`${directory}/auth.json`)
      expect(Number(mode) & 0o777).toBe(0o600)
      expect(yield* fs.readDirectory(directory)).toEqual(["auth.json"])
    }).pipe(Effect.scoped, Effect.provide(NodeServices.layer))
  )
})
