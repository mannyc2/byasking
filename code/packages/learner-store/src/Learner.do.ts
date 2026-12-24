import * as Cloudflare from "@alchemy.run/cloudflare"
import { RuntimeContext } from "alchemy/RuntimeContext"
import { Config, Context, DateTime, Effect, Layer, Option, Result, Schema } from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import { LearnerId } from "@tutor/domain"
import { ReviewScheduler } from "@tutor/scheduler"
import { layerDurableObject } from "./db/durableObject.ts"
import { OutboxDispatcher } from "./dispatch.ts"
import { closeReply, LIVE_TAG, LiveAttachment, LiveHub, readLiveRequest } from "./live.ts"
import { learnerMigrations } from "./migrations.ts"
import { AlarmClock, LearnerObject, LiveSockets } from "./object.ts"
import { AnalyticsKey } from "./repos/outbox.ts"
import { SecretsKey } from "./repos/secrets.ts"
import type { WireResult } from "./wire.ts"
import { learnerServices } from "./services.ts"

export interface LearnerShape {
  /** One method of the learner's object, by name, Schema-encoded both ways. Use `learnerClient` for the types. */
  readonly call: (method: string, input: unknown) => Effect.Effect<WireResult>
}

/**
 * One SQLite-backed object per learner, addressed by learner id. The class is an identifier; `.make()` is the code.
 * Its host Worker provides {@link OutboxDispatcher}, bound to the notifications and analytics queues, and
 * `ANALYTICS_KEY`.
 */
export class Learner extends Cloudflare.DurableObject<Learner, LearnerShape>()("Learner") {}

/**
 * The key that seals the learner's secrets, when the Worker has `KEY_ENCRYPTION_KEY`: derived once per activation.
 * Without it the object still runs, and only a call that touches a secret fails.
 */
const secretsKey = Layer.unwrap(
  Effect.map(Effect.orDie(Config.option(Config.Redacted("KEY_ENCRYPTION_KEY"))), (key) =>
    Option.match(key, { onNone: () => Layer.empty, onSome: SecretsKey.layer })
  )
)

/** The analytics key and the scheduler (`SCHEDULER`: `ladder`, the default, or `fsrs6`), from the Worker's environment. */
const environment = Layer.mergeAll(
  AnalyticsKey.layerConfig.pipe(Layer.provide(Mac.layerWebCrypto), Layer.provide(SecureRandom.layerWebCrypto)),
  ReviewScheduler.layer
)

const refuse = (status: number, message: string) =>
  HttpServerResponse.jsonUnsafe({ error: "refused", message }, { status })

export default Learner.make(
  Effect.gen(function* () {
    const migrations = yield* learnerMigrations
    const dispatcher = yield* OutboxDispatcher
    // @effect-diagnostics-next-line returnEffectInGen:off -- Alchemy runs the inner Effect once per activation
    return Effect.gen(function* () {
      const state = yield* Cloudflare.DurableObjectState
      const runtime = yield* RuntimeContext
      const inRuntime = <A>(effect: Effect.Effect<A, never, RuntimeContext>) =>
        Effect.provideService(effect, RuntimeContext, runtime)
      const name = Schema.decodeUnknownOption(LearnerId)(state.id.name)
      if (Option.isNone(name))
        return yield* Effect.die("A Learner object is addressed by its learner id: use getByName")

      const clock = AlarmClock.of({
        set: (at) =>
          inRuntime(
            Option.match(at, {
              onNone: () => state.storage.deleteAlarm(),
              onSome: (t) => state.storage.setAlarm(DateTime.toEpochMillis(t))
            })
          )
      })
      const liveSockets = inRuntime(state.getWebSockets(LIVE_TAG))
      // When the account is deleted, every page still open on it is told so and closed.
      const sockets = Layer.succeed(LiveSockets, {
        closeAll: (code, reason) =>
          Effect.gen(function* () {
            const open = Array.from(yield* liveSockets)
            yield* Effect.forEach(open, (socket) => Effect.ignoreCause(socket.close(code, reason)), {
              concurrency: 1,
              discard: true
            })
            return open.length
          })
      })
      // Built once per activation, in the activation's scope: migrations apply here, before any method runs.
      const services = yield* Layer.build(
        LearnerObject.layer(name.value).pipe(
          // Both are optional to the object, so they go right beside it: neither is a requirement its type names.
          Layer.provide([sockets, secretsKey]),
          Layer.provide(learnerServices),
          Layer.provide(environment),
          Layer.provide(LiveHub.layer(liveSockets)),
          Layer.provide(layerDurableObject(migrations)),
          Layer.provide(Layer.succeed(AlarmClock, clock)),
          Layer.provide(Layer.succeed(OutboxDispatcher, dispatcher)),
          Layer.orDie
        )
      )
      const object = Context.get(services, LearnerObject)

      return {
        call: object.call,
        alarm: () => object.alarm,
        // The session page's live socket at /api/live. The Api Worker has checked the cookie and set the principal
        // header. The socket is hibernatable, so an idle object with pages open costs nothing.
        fetch: Effect.gen(function* () {
          const request = yield* HttpServerRequest.HttpServerRequest
          const url = new URL(request.url, "https://learner.internal")
          const { length: open } = yield* liveSockets
          const live = readLiveRequest(url, (header) => request.headers[header.toLowerCase()] ?? null, open)
          if (Result.isFailure(live)) return refuse(live.failure.status, live.failure.message)
          if (live.success.learnerId !== name.value) return refuse(401, "This socket isn't for this learner.")
          const [response, socket] = yield* Cloudflare.upgrade({ tags: [LIVE_TAG] })
          yield* socket.setAttachment(LiveAttachment, live.success).pipe(Effect.orDie)
          return response
        }),
        webSocketMessage: () => Effect.void,
        // Answering finishes the close. It can throw when the page has gone already, and then there is nothing to do.
        webSocketClose: (socket: Cloudflare.WebSocket, code: number, reason: string) => {
          const reply = closeReply(code, reason)
          return Effect.ignoreCause(socket.close(reply.code, reply.reason))
        },
        webSocketError: () => Effect.void
      }
    })
  })
)
