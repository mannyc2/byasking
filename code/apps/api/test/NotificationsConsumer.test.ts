import { describe, expect, it } from "@effect/vitest"
import { Effect, Fiber, Layer, Option } from "effect"
import { TestClock } from "effect/testing"
import { Mailer, MailFailed, type MailMessage, UnsubscribeTokens } from "../src/mail.ts"
import { KvTable, tableBackend } from "../src/oauthStore.ts"
import { NotificationsConsumer, NotificationStore } from "../src/queues/notifications.ts"
import { LearnerContacts } from "../src/services.ts"
import { ConfigTest } from "./support/harness.ts"
import { nodeSql } from "../src/testing/sqlite.ts"
import { batchOf } from "./support/queue.ts"

const due = (key: string, learnerId = "lrn_ada") => ({
  _tag: "ReviewDue",
  dedupeKey: key,
  learnerId,
  dueAt: "2026-12-19T08:00:00.000Z",
  dueCount: 3
})

const setup = (
  options: {
    readonly mailFails?: (to: string) => boolean
    readonly beforeMail?: Effect.Effect<void>
  } = {}
) => {
  const mail: Array<MailMessage> = []
  const layer = Layer.mergeAll(
    Layer.succeed(NotificationStore, tableBackend(new KvTable(nodeSql()))),
    Layer.succeed(LearnerContacts, {
      emailOf: (id) => Effect.succeed(id === "lrn_gone" ? Option.none() : Option.some(`${id}@example.com`))
    }),
    Layer.succeed(Mailer, {
      send: (message) =>
        options.mailFails?.(message.to)
          ? Effect.fail(new MailFailed({ code: "E_UNKNOWN" }))
          : Effect.andThen(
              options.beforeMail ?? Effect.void,
              Effect.sync(() => void mail.push(message))
            )
    }),
    // Signed at once: WebCrypto answers in real time, which the test's clock doesn't wait for.
    Layer.mock(UnsubscribeTokens, { sign: (learnerId) => Effect.succeed(`${learnerId}.signed`) }),
    ConfigTest()
  )
  return { layer, mail }
}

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
      expect(mail[0]!.text).toContain("/api/unsubscribe?token=lrn_ada.signed")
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
