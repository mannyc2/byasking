/// <reference types="vite/client" />
/**
 * A test Worker for the live socket, run in workerd by live.workerd.test.ts. It hosts the learner's object the way
 * Learner.do.ts does (the real LearnerObject, its generated migrations on Durable Object SQLite, hibernatable sockets),
 * behind the app's real /api/live route. Sign-in is faked: `?user=` names the learner.
 */
import { DurableObject } from "cloudflare:workers"
import {
  DurableObjectState as ObjectState,
  fromDurableObjectState
} from "@alchemy.run/cloudflare/Workers/DurableObjectState"
import { RuntimeContext } from "alchemy/RuntimeContext"
import { Effect, Layer, ManagedRuntime, Option, Redacted, Result, Schema } from "effect"
import { Mac, SecureRandom } from "effect/crypto"
import { HttpRouter, HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http"
import { LearnerId } from "@tutor/domain"
import {
  AlarmClock,
  AnalyticsKey,
  learnerClient,
  LearnerObject,
  learnerServices,
  LiveHub,
  OutboxDispatcher
} from "@tutor/learner-store"
import { layerDurableObject } from "@tutor/learner-store/db/durableObject"
import { closeReply, LIVE_TAG, LiveAttachment, readLiveRequest } from "@tutor/learner-store/live"
import { ReviewScheduler } from "@tutor/scheduler"
import { GlobalDatabase } from "../../src/auth/d1Session.ts"
import { OAuthServer } from "../../src/auth/oauthServer.ts"
import { WebRoutes } from "../../src/http/webRoutes.ts"
import { Learners, WebAccounts } from "../../src/services.ts"

interface Env {
  readonly LEARNER: DurableObjectNamespace<Learner>
}

const files = import.meta.glob<string>("../../../../packages/learner-store/drizzle/*/migration.sql", {
  query: "?raw",
  import: "default",
  eager: true
})
/** The generated migrations, by folder name, as drizzle-kit's own bundle for Durable Objects lists them. */
const migrations = Object.fromEntries(Object.entries(files).map(([path, sql]) => [path.split("/").at(-2)!, sql]))

const CryptoLive = Mac.layerWebCrypto.pipe(Layer.provideMerge(SecureRandom.layerWebCrypto))

export class Learner extends DurableObject<Env> {
  private readonly runtime: ManagedRuntime.ManagedRuntime<LearnerObject, never>

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    const state = fromDurableObjectState(ctx)
    this.runtime = ManagedRuntime.make(
      LearnerObject.layer(LearnerId.make(ctx.id.name!)).pipe(
        Layer.provide(learnerServices),
        Layer.provide([AnalyticsKey.layer(Redacted.make("analytics-test-key")), ReviewScheduler.ladder]),
        Layer.provide(LiveHub.layer(Effect.provide(state.getWebSockets(LIVE_TAG), RuntimeContext.phantom))),
        Layer.provide(layerDurableObject({ migrations })),
        Layer.provide([
          Layer.succeed(ObjectState, state),
          Layer.succeed(AlarmClock, { set: () => Effect.void }),
          Layer.succeed(OutboxDispatcher, { send: () => Effect.void }),
          CryptoLive,
          RuntimeContext.phantom
        ]),
        Layer.orDie
      )
    )
  }

  call(method: string, wire: unknown) {
    return this.runtime.runPromise(LearnerObject.use((object) => object.call(method, wire)))
  }

  /** How many live sockets the object holds, to check that a closed page lets go of its socket. */
  async openSockets() {
    return this.ctx.getWebSockets(LIVE_TAG).length
  }

  override async fetch(request: Request): Promise<Response> {
    const open = this.ctx.getWebSockets(LIVE_TAG).length
    const live = readLiveRequest(new URL(request.url), (name) => request.headers.get(name), open)
    if (Result.isFailure(live)) {
      return Response.json({ error: "refused", message: live.failure.message }, { status: live.failure.status })
    }
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server!, [LIVE_TAG])
    server!.serializeAttachment(Schema.encodeSync(LiveAttachment)(live.success))
    return new Response(null, { status: 101, webSocket: client! })
  }

  override webSocketClose(ws: WebSocket, code: number, reason: string) {
    const reply = closeReply(code, reason)
    ws.close(reply.code, reply.reason)
  }
}

/** The user's row in the directory is all the route reads from D1. Here the user's id is the learner's too. */
const directory = (): D1Database => {
  const statement = { bind: (id: string) => ({ raw: async () => [[id, id, "g", "active", 0, null]] }) }
  const database = { prepare: () => statement, withSession: () => ({ ...database, getBookmark: () => null }) }
  return database as unknown as D1Database
}

const services = (env: Env) =>
  Layer.mergeAll(
    Layer.succeed(GlobalDatabase, directory()),
    Layer.succeed(WebAccounts, {
      currentUser: Effect.map(HttpServerRequest.HttpServerRequest, ({ originalUrl }) =>
        Option.map(Option.fromNullishOr(new URL(originalUrl, "https://tutor").searchParams.get("user")), (id) => ({
          id,
          email: `${id}@tutor.test`
        }))
      ),
      sendMagicLink: () => Effect.void,
      routes: Effect.succeed(HttpServerResponse.empty({ status: 404 }))
    }),
    Layer.mock(OAuthServer, {
      address: "https://tutor.test/mcp",
      routes: Effect.succeed(HttpServerResponse.empty({ status: 404 })),
      stepUp: () => HttpServerResponse.empty({ status: 403 }),
      agentsOf: () => Effect.succeed([])
    }),
    Layer.succeed(Learners, {
      object: ({ learnerId }) =>
        learnerClient((method, wire) => Effect.promise(() => env.LEARNER.getByName(learnerId).call(method, wire))),
      // Alchemy's stub hands a 101 back the same way: the Response itself, with its socket.
      live: ({ learnerId }, request) =>
        Effect.gen(function* () {
          const upgrade = yield* HttpServerRequest.toWeb(request)
          const response = yield* Effect.promise(() => env.LEARNER.getByName(learnerId).fetch(upgrade))
          return HttpServerResponse.raw(response, { status: response.status })
        }).pipe(Effect.orDie)
    }),
    SecureRandom.layerWebCrypto
  )

const serve = (request: Request, env: Env) =>
  Effect.gen(function* () {
    const app = yield* HttpRouter.toHttpEffect(WebRoutes.pipe(Layer.provide(HttpServer.layerServices)))
    const response = yield* Effect.provideService(
      app,
      HttpServerRequest.HttpServerRequest,
      HttpServerRequest.fromWeb(request)
    )
    return response.body._tag === "Raw" && response.body.body instanceof Response
      ? response.body.body
      : HttpServerResponse.toWeb(response)
  }).pipe(Effect.provide(services(env)), Effect.scoped)

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === "/test/call") {
      const { learnerId, method, wire } = (await request.json()) as any
      const answer: Promise<unknown> = env.LEARNER.getByName(learnerId).call(method, wire)
      return Response.json(await answer)
    }
    if (url.pathname === "/test/sockets") {
      return Response.json(await env.LEARNER.getByName(url.searchParams.get("learner")!).openSockets())
    }
    return Effect.runPromise(serve(request, env))
  }
}
