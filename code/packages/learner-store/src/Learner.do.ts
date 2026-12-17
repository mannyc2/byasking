import * as Cloudflare from "@alchemy.run/cloudflare"
import { DateTime, Effect, Schema } from "effect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import { Principal } from "@tutor/core"
import { ReviewScheduler } from "@tutor/scheduler"
import { LearnerEngine, lookupContract } from "./engine.ts"
import { fromDurableObjectStorage } from "./sql.ts"
import { inProcessStore } from "./inProcess.ts"
import { makeLegacyLane } from "./legacyLane.ts"
import { attach, broadcast, hasCourse, LIVE_TAG, type LiveSocketLike, readLiveRequest, sendView } from "./live.ts"
import { runCall } from "./waiting.ts"
import { decodeInput, encodeResult, type WireResult } from "./wire.ts"

export interface LearnerShape {
  /** One tool call for this learner. Arguments and result are JSON encoded with the contract's schemas. */
  readonly call: (principal: unknown, tool: string, input: unknown) => Effect.Effect<WireResult>
  /** One request on the legacy MCP lane (2025-11-25 sessions), already authenticated by the router. */
  readonly legacy: (principal: unknown, request: Request) => Effect.Effect<Response>
}

/** One SQLite-backed object per learner, addressed by learner id. The class is an identifier; .make() is the code. */
export class Learner extends Cloudflare.DurableObject<Learner, LearnerShape>()("Learner") {}

const decodePrincipal = Schema.decodeUnknownSync(Principal)

export default Learner.make(
  Effect.gen(function*() {
    const scheduler = yield* ReviewScheduler
    const state = yield* Cloudflare.DurableObjectState
    return Effect.gen(function*() {
      // Per activation: migrations run lazily here on the first wake after a deploy, then the log is loaded.
      const engine = new LearnerEngine(fromDurableObjectStorage(state.raw.storage as any), {
        schedule: scheduler.next,
        newId: () => crypto.randomUUID()
      })
      // Sessions on the legacy lane live in memory for as long as this object stays awake.
      const lane = makeLegacyLane()

      /** The open live sockets, found again by their tag after the object wakes from hibernation. */
      const sockets = (): ReadonlyArray<LiveSocketLike> => (state.raw as any).getWebSockets(LIVE_TAG)
      /** After a call, every live socket gets its view if the call moved the store. */
      const afterCall = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
        Effect.gen(function*() {
          const before = engine.lastSeq()
          const result = yield* effect
          if (engine.lastSeq() !== before) {
            const now = yield* DateTime.now
            broadcast(engine, sockets(), now)
          }
          return result
        })

      return {
        legacy: (principal: unknown, request: Request) =>
          afterCall(Effect.promise(() => {
            const p = decodePrincipal(principal)
            return lane.handle(request, p, inProcessStore(engine, p))
          })),
        call: (principal: unknown, tool: string, input: unknown) =>
          afterCall(Effect.gen(function*() {
            const contract = lookupContract(tool)
            if (contract === undefined) return yield* Effect.die(`Learner object has no tool ${tool}`)
            const p = decodePrincipal(principal)
            return encodeResult(contract, yield* runCall(engine, p, contract, decodeInput(contract, input)))
          })),
        // The session page's live socket. The Api Worker has checked the cookie and set the principal header.
        // The socket is hibernatable, so an idle object with pages open costs nothing.
        fetch: Effect.gen(function*() {
          const request = yield* HttpServerRequest.HttpServerRequest
          const live = readLiveRequest(request.url.startsWith("http") ? request.url : `https://learner${request.url}`, {
            get: (name) => request.headers[name.toLowerCase()] ?? null
          })
          if ("status" in live) {
            return HttpServerResponse.jsonUnsafe({ error: "refused", message: live.message }, { status: live.status })
          }
          const now = yield* DateTime.now
          if (!hasCourse(engine, live.principal, live.courseId, now)) {
            return HttpServerResponse.jsonUnsafe({ error: "unknown_course", message: "You aren't enrolled in this course." }, { status: 404 })
          }
          const [response, socket] = yield* Cloudflare.upgrade({ tags: [LIVE_TAG] })
          const raw = socket.ws as unknown as LiveSocketLike
          attach(raw, live.courseId, live.principal)
          sendView(engine, raw, now)
          return response
        }),
        webSocketMessage: () => Effect.void,
        webSocketClose: (socket: Cloudflare.WebSocket, code: number, reason: string) =>
          // 1005 and 1006 can't be sent back; any other code is echoed to finish the close.
          code === 1005 || code === 1006 ? Effect.void : socket.close(code, reason),
        webSocketError: () => Effect.void
      }
    })
  }).pipe(Effect.provide(ReviewScheduler.layer), Effect.orDie)
)
