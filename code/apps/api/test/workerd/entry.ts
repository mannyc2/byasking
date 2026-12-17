/**
 * A test Worker for the live socket, run in workerd by live.workerd.test.ts. It hosts the learner's object
 * with the same pieces as Learner.do.ts (the engine on Durable Object SQLite, runCall, and the live socket
 * helpers), behind the real /api/live handler. Sign-in is faked: `?user=` names the learner.
 */
import { DurableObject } from "cloudflare:workers"
import { DateTime, Effect, Schema } from "effect"
import { Principal } from "@tutor/core"
import { ladderNext } from "@tutor/scheduler"
import { LearnerEngine, lookupContract } from "@tutor/learner-store/engine"
import { fromDurableObjectStorage } from "@tutor/learner-store/sql"
import { runCall } from "@tutor/learner-store/waiting"
import { decodeInput, encodeResult } from "@tutor/learner-store/wire"
import { attach, broadcast, hasCourse, LIVE_TAG, type LiveSocketLike, readLiveRequest, sendView } from "@tutor/learner-store/live"
import { handleLive } from "../../src/live.ts"

const decodePrincipal = Schema.decodeUnknownSync(Principal)

interface Env {
  readonly LEARNER: DurableObjectNamespace<Learner>
}

export class Learner extends DurableObject<Env> {
  private readonly engine: LearnerEngine

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.engine = new LearnerEngine(fromDurableObjectStorage(ctx.storage as any), {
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
    const result = await Effect.runPromise(runCall(this.engine, decodePrincipal(principal), contract, decodeInput(contract, input)))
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
    const live = await handleLive(request, {
      currentUser: async (r) => {
        const id = new URL(r.url).searchParams.get("user")
        return id === null ? null : { id, email: `${id}@tutor.test` }
      },
      timeZoneOf: async () => "UTC",
      live: (learnerId, r) => env.LEARNER.getByName(learnerId).fetch(r)
    })
    return live ?? new Response("Not found", { status: 404 })
  }
}
