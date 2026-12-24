import { createHmac } from "node:crypto"
import { describe, expect, it } from "@effect/vitest"
import { Effect, Fiber, Layer, Option, Redacted } from "effect"
import { HttpClient } from "effect/http"
import { TestClock } from "effect/testing"
import { NotificationRouter } from "@tutor/core"
import { LearnerId } from "@tutor/domain"
import { Mailer, MailFailed, type MailMessage } from "../src/mail.ts"
import { KvTable, tableBackend } from "../src/oauthStore.ts"
import {
  McpEventWebhook,
  NotificationsConsumer,
  NotificationStore,
  notificationRouter
} from "../src/queues/notifications.ts"
import { LearnerContacts } from "../src/services.ts"
import { CryptoLive } from "../src/testing/bindings.ts"
import { ConfigTest } from "./support/harness.ts"
import { fakeHttp } from "../../../packages/domain/test/fakeHttp.ts"
import { nodeSql } from "../src/testing/sqlite.ts"
import { batchOf } from "./support/queue.ts"

const SECRET = "endpoint-secret"
const ada = LearnerId.make("lrn_ada")
const endpoint = { url: "https://agent.example/hooks", secret: Redacted.make(SECRET) }
const due = (key: string, learnerId = "lrn_ada") => ({
  _tag: "ReviewDue",
  dedupeKey: key,
  learnerId,
  dueAt: "2026-12-19T08:00:00.000Z",
  dueCount: 3
})

const setup = (
  options: {
    readonly webhookStatus?: number
    /** Answers instead of the endpoint. */
    readonly webhook?: () => Effect.Effect<never>
    readonly mailFails?: (to: string) => boolean
    readonly beforeMail?: Effect.Effect<void>
  } = {}
) => {
  const mail: Array<MailMessage> = []
  const http = fakeHttp(() => new Response(null, { status: options.webhookStatus ?? 202 }))
  const layer = notificationRouter.pipe(
    Layer.provide(
      McpEventWebhook.layer.pipe(
        Layer.provide(
          options.webhook === undefined
            ? http.layer
            : Layer.succeed(HttpClient.HttpClient, HttpClient.make(options.webhook))
        )
      )
    ),
    Layer.provideMerge(Layer.succeed(NotificationStore, tableBackend(new KvTable(nodeSql())))),
    Layer.provide(
      Layer.succeed(LearnerContacts, {
        emailOf: (id) => Effect.succeed(id === "lrn_gone" ? Option.none() : Option.some(`${id}@example.com`))
      })
    ),
    Layer.provide(
      Layer.succeed(Mailer, {
        send: (message) =>
          options.mailFails?.(message.to)
            ? Effect.fail(new MailFailed({ code: "E_UNKNOWN" }))
            : Effect.andThen(
                options.beforeMail ?? Effect.void,
                Effect.sync(() => void mail.push(message))
              )
      })
    ),
    Layer.provide(Layer.merge(ConfigTest(), CryptoLive))
  )
  return { layer, mail, requests: http.requests }
}
const register = Effect.flatMap(NotificationRouter, (router) => router.registerEndpoint(ada, endpoint))

describe("NotificationsConsumer", () => {
  it.effect("sends each reminder once, however often the queue delivers it", () => {
    const { layer, mail } = setup()
    return Effect.gen(function* () {
      const first = batchOf([due("r1"), due("r1"), due("r2")])
      yield* NotificationsConsumer(first.stream)
      const again = batchOf([due("r1"), due("r2")])
      yield* NotificationsConsumer(again.stream)
      expect(mail).toHaveLength(2)
      expect(mail[0]).toMatchObject({ to: "lrn_ada@example.com", subject: "3 skills are due for review" })
      expect(mail[0]!.text).toContain("https://tutor-dev.tutor.test")
      expect(first.settled).toEqual({ m1: "ack", m2: "ack", m3: "ack" })
      expect(again.settled).toEqual({ m1: "ack", m2: "ack" })
    }).pipe(Effect.provide(layer))
  })

  it.effect("sends five at a time, so one slow delivery doesn't hold up the rest", () => {
    let busy = 0
    let most = 0
    const { layer, mail } = setup({
      beforeMail: Effect.sync(() => {
        busy += 1
        most = Math.max(most, busy)
      }).pipe(
        Effect.andThen(Effect.sleep("1 second")),
        Effect.andThen(
          Effect.sync(() => {
            busy -= 1
          })
        )
      )
    })
    return Effect.gen(function* () {
      const { settled, stream } = batchOf(Array.from({ length: 10 }, (_, i) => due(`r${i}`)))
      const sending = yield* Effect.forkChild(NotificationsConsumer(stream))
      yield* TestClock.adjust("2 seconds")
      yield* Fiber.join(sending)
      expect(most).toBe(5)
      expect(mail).toHaveLength(10)
      expect(Object.values(settled)).toEqual(Array.from({ length: 10 }, () => "ack"))
    }).pipe(Effect.provide(layer))
  })

  it.effect("retries a failed or unreadable job alone, and sends the ones beside it", () => {
    const { layer, mail } = setup({ mailFails: (to) => to.startsWith("lrn_bob") })
    return Effect.gen(function* () {
      const { settled, stream } = batchOf([
        due("r1", "lrn_bob"),
        { _tag: "ReviewDue" },
        due("r2"),
        due("r3", "lrn_gone")
      ])
      yield* NotificationsConsumer(stream)
      expect(settled).toEqual({ m1: "retry", m2: "retry", m3: "ack", m4: "ack" })
      expect(mail.map(({ to }) => to)).toEqual(["lrn_ada@example.com"])
    }).pipe(Effect.provide(layer))
  })
})

describe("McpEventWebhook", () => {
  it.effect("signs the event so the receiver can check it, and sends no email as well", () => {
    const { layer, mail, requests } = setup()
    return Effect.gen(function* () {
      yield* TestClock.setTime(1_766_131_200_500)
      yield* register
      yield* NotificationsConsumer(batchOf([due("r1")]).stream)
      expect(requests).toHaveLength(1)
      const { body, headers, url } = requests[0]!
      expect(url).toBe(endpoint.url)
      expect(JSON.parse(body)).toEqual({ type: "reviews.due", dueAt: "2026-12-19T08:00:00.000Z", dueCount: 3 })
      expect(headers.get("webhook-id")).toBe("r1")
      expect(headers.get("webhook-timestamp")).toBe("1766131200")
      // Checked the receiver's way, with Node's own HMAC.
      const expected = createHmac("sha256", SECRET).update(`r1.1766131200.${body}`).digest("base64")
      expect(headers.get("webhook-signature")).toBe(`v1,${expected}`)
      expect(mail).toEqual([])
    }).pipe(Effect.provide(layer))
  })

  it.effect("forgets an endpoint that says it is gone, and mails that reminder and the next", () => {
    const { layer, mail, requests } = setup({ webhookStatus: 410 })
    return Effect.gen(function* () {
      yield* register
      const first = batchOf([due("r1")])
      yield* NotificationsConsumer(first.stream)
      yield* NotificationsConsumer(batchOf([due("r2")]).stream)
      expect(requests).toHaveLength(1)
      expect(mail).toHaveLength(2)
      expect(first.settled).toEqual({ m1: "ack" })
    }).pipe(Effect.provide(layer))
  })

  it.effect("gives up on an endpoint that doesn't answer in 15 seconds, and mails instead", () => {
    const { layer, mail } = setup({ webhook: () => Effect.never })
    return Effect.gen(function* () {
      yield* register
      const { settled, stream } = batchOf([due("r1")])
      const sending = yield* Effect.forkChild(NotificationsConsumer(stream))
      yield* TestClock.adjust("14 seconds")
      expect(mail).toEqual([])
      yield* TestClock.adjust("1 second")
      yield* Fiber.join(sending)
      expect(mail).toHaveLength(1)
      expect(settled).toEqual({ m1: "ack" })
    }).pipe(Effect.provide(layer))
  })

  it.effect("falls back to email when the endpoint refuses, and stops once it is turned off", () => {
    const { layer, mail, requests } = setup({ webhookStatus: 403 })
    return Effect.gen(function* () {
      yield* register
      const refused = batchOf([due("r1")])
      yield* NotificationsConsumer(refused.stream)
      expect(requests).toHaveLength(1)
      expect(mail).toHaveLength(1)
      expect(refused.settled).toEqual({ m1: "ack" })
      yield* (yield* NotificationRouter).disableEndpoint(ada)
      yield* NotificationsConsumer(batchOf([due("r2")]).stream)
      expect(requests).toHaveLength(1)
      expect(mail).toHaveLength(2)
    }).pipe(Effect.provide(layer))
  })
})
