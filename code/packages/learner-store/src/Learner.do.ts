import * as Cloudflare from "@alchemy.run/cloudflare"
import { RuntimeContext } from "alchemy/RuntimeContext"
import { Context, DateTime, Effect, Layer, Option, Result, Schema } from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import { LearnerId } from "@tutor/domain"
import { ReviewScheduler } from "@tutor/scheduler"
import { layerDurableObject } from "./db/durableObject.ts"
import { OutboxDispatcher } from "./dispatch.ts"
import { LIVE_TAG, LiveAttachment, LiveHub, readLiveRequest } from "./live.ts"
import { AlarmClock, LearnerObject } from "./object.ts"
import { AnalyticsKey } from "./repos/outbox.ts"
import type { WireResult } from "./rpc.ts"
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

/** The generated migrations, relative to where Alchemy runs (`apps/infra`). Read at deploy, embedded in the bundle. */
export const LEARNER_MIGRATIONS_PATH = "../../packages/learner-store/drizzle"

/** The analytics key and the scheduler, from the Worker's environment. */
const environment = Layer.mergeAll(
  AnalyticsKey.layerConfig.pipe(Layer.provide(Mac.layerWebCrypto), Layer.provide(SecureRandom.layerWebCrypto)),
  ReviewScheduler.layer
)

const refuse = (status: number, message: string) =>
  HttpServerResponse.jsonUnsafe({ error: "refused", message }, { status })

export default Learner.make(
  Effect.gen(function* () {
    const migrations = yield* Cloudflare.SqlMigrations(LEARNER_MIGRATIONS_PATH)
    const dispatcher = yield* OutboxDispatcher
    // oxlint-disable-next-line effecttsgo/return-effect-in-gen -- Alchemy runs the inner Effect once per activation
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
      // Built once per activation, in the activation's scope: migrations apply here, before any method runs, and
      // the live hub's subscriber lives as long as the object stays awake.
      const services = yield* Layer.build(
        LearnerObject.layer(name.value).pipe(
          Layer.provide(learnerServices),
          Layer.provide(environment),
          Layer.provide(LiveHub.layer(inRuntime(state.getWebSockets(LIVE_TAG)))),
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
          const live = readLiveRequest(url, (header) => request.headers[header.toLowerCase()] ?? null)
          if (Result.isFailure(live)) return refuse(live.failure.status, live.failure.message)
          if (live.success.learnerId !== name.value) return refuse(401, "This socket isn't for this learner.")
          const [response, socket] = yield* Cloudflare.upgrade({ tags: [LIVE_TAG] })
          yield* socket.setAttachment(LiveAttachment, live.success).pipe(Effect.orDie)
          return response
        }),
        webSocketMessage: () => Effect.void,
        webSocketClose: (socket: Cloudflare.WebSocket, code: number, reason: string) =>
          // 1005 and 1006 can't be sent back; any other code is echoed to finish the close.
          code === 1005 || code === 1006 ? Effect.void : socket.close(code, reason),
        webSocketError: () => Effect.void
      }
    })
  })
)
