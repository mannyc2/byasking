/**
 * A test Worker for the live socket, run in workerd by live.workerd.test.ts. It hosts the learner's object
 * with the same pieces as Learner.do.ts (the engine on Durable Object SQLite and the live socket helpers), behind the
 * app's real /api/live route. Sign-in is faked: `?user=` names the learner.
 */
import { DurableObject } from "cloudflare:workers"
import { DateTime, Effect, Layer, Option, Schema } from "effect"
import { HttpRouter, HttpServer, HttpServerRequest, HttpServerResponse } from "effect/http"
import { Principal } from "@tutor/core"
import { ladderNext } from "@tutor/scheduler"
import { LearnerEngine, lookupContract } from "@tutor/learner-store"
import { decodeInput, encodeResult } from "@tutor/learner-store/wire"
import { attach, broadcast, hasCourse, LIVE_TAG, type LiveSocketLike, readLiveRequest, sendView } from "@tutor/learner-store/live"
import { GlobalDatabase } from "../../src/auth/d1Session.ts"
import { OAuthServer } from "../../src/auth/oauthServer.ts"
import { durableObjectSql } from "../../src/doSql.ts"
import { WebRoutes } from "../../src/http/webRoutes.ts"
import { Learners, WebAccounts } from "../../src/services.ts"

const decodePrincipal = Schema.decodeUnknownSync(Principal)

interface Env {
  readonly LEARNER: DurableObjectNamespace<Learner>
}

export class Learner extends DurableObject<Env> {
  private readonly engine: LearnerEngine

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.engine = new LearnerEngine(durableObjectSql(ctx.storage), {
      schedule: ladderNext,
      newId: () => crypto.randomUUID()
    })
  }

  private sockets(): ReadonlyArray<LiveSocketLike> {
    return this.ctx.getWebSockets(LIVE_TAG) as unknown as ReadonlyArray<LiveSocketLike>
  }

  async call(principal: unknown, tool: string, input: unknown) {
    const contract = lookupContract(tool)!
    const before = this.engine.lastSeq()
    const result = this.engine.handle(decodePrincipal(principal), contract, decodeInput(contract, input), DateTime.nowUnsafe())
    if (this.engine.lastSeq() !== before) broadcast(this.engine, this.sockets(), DateTime.nowUnsafe())
    return encodeResult(contract, result)
  }

  /** How many live sockets the object holds, to check that a closed page lets go of its socket. */
  async openSockets() {
    return this.sockets().length
  }

  override async fetch(request: Request): Promise<Response> {
    const live = readLiveRequest(request.url, request.headers)
    if ("status" in live) return Response.json({ error: "refused", message: live.message }, { status: live.status })
    const now = DateTime.nowUnsafe()
    if (!hasCourse(this.engine, live.principal, live.courseId, now)) {
      return Response.json({ error: "unknown_course", message: "You aren't enrolled in this course." }, { status: 404 })
    }
    const [client, server] = Object.values(new WebSocketPair())
    this.ctx.acceptWebSocket(server!, [LIVE_TAG])
    attach(server as unknown as LiveSocketLike, live.courseId, live.principal)
    sendView(this.engine, server as unknown as LiveSocketLike, now)
    return new Response(null, { status: 101, webSocket: client! })
  }

  override webSocketClose(ws: WebSocket, code: number, reason: string) {
    if (code !== 1005 && code !== 1006) ws.close(code, reason)
  }
}

/** One account row per learner is all the route reads from D1. */
const accounts = (): D1Database => {
  const statement = { bind: (id: string) => ({ raw: async () => [[id]], all: async () => ({ results: [{ id }] }) }) }
  const database = { prepare: () => statement, withSession: () => ({ ...database, getBookmark: () => null }) }
  return database as unknown as D1Database
}

const services = (env: Env) =>
  Layer.mergeAll(
    Layer.succeed(GlobalDatabase, accounts()),
    Layer.succeed(WebAccounts, {
      currentUser: Effect.map(HttpServerRequest.HttpServerRequest, ({ originalUrl }) =>
        Option.map(
          Option.fromNullishOr(new URL(originalUrl, "https://tutor").searchParams.get("user")),
          (id) => ({ id, email: `${id}@tutor.test` })
        )),
      sendMagicLink: () => Effect.void,
      routes: Effect.succeed(HttpServerResponse.empty({ status: 404 }))
    }),
    Layer.mock(OAuthServer, {
      routes: Effect.succeed(HttpServerResponse.empty({ status: 404 })),
      stepUp: () => HttpServerResponse.empty({ status: 403 })
    }),
    Layer.succeed(Learners, {
      store: () => ({ call: () => Effect.die("not used here") }),
      // Alchemy's stub hands a 101 back the same way: the Response itself, with its socket.
      live: (learnerId, request) =>
        Effect.gen(function*() {
          const upgrade = yield* HttpServerRequest.toWeb(request)
          const response = yield* Effect.promise(() => env.LEARNER.getByName(learnerId).fetch(upgrade))
          return HttpServerResponse.raw(response, { status: response.status })
        }).pipe(Effect.orDie)
    })
  )

const serve = (request: Request, env: Env) =>
  Effect.gen(function*() {
    const app = yield* HttpRouter.toHttpEffect(WebRoutes.pipe(Layer.provide(HttpServer.layerServices)))
    const response = yield* Effect.provideService(app, HttpServerRequest.HttpServerRequest, HttpServerRequest.fromWeb(request))
    return response.body._tag === "Raw" && response.body.body instanceof Response
      ? response.body.body
      : HttpServerResponse.toWeb(response)
  }).pipe(Effect.provide(services(env)), Effect.scoped)

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname === "/test/call") {
      const { learnerId, principal, tool, input } = (await request.json()) as any
      return Response.json(await env.LEARNER.getByName(learnerId).call(principal, tool, input))
    }
    if (url.pathname === "/test/sockets") {
      return Response.json(await env.LEARNER.getByName(url.searchParams.get("learner")!).openSockets())
    }
    return Effect.runPromise(serve(request, env))
  }
}
