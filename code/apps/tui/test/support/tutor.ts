/** The tutor's server in memory: the app's own services run against it, and nothing leaves the process. */
import { BOOKMARK_HEADER } from "@tutor/client/bookmark"
import { Effect, Layer } from "effect"
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http"
import * as Socket from "effect/socket/Socket"
import { Browser } from "../../src/browser.ts"
import * as wire from "./wire.ts"

/** One request as the server got it. */
export interface Asked {
  readonly method: string
  readonly path: string
  readonly search: URLSearchParams
  readonly authorization: string | undefined
  readonly bookmark: string | undefined
  readonly body: string
}

/** JSON to answer with, or a whole response. */
export type Answer = (asked: Asked) => unknown

type Listener = Parameters<Socket.WebSocketLike["addEventListener"]>[1]

/** The app's end of the live socket, with the test as the server. */
export class FakeSocket implements Socket.WebSocketLike {
  readyState = 0
  readonly url: string
  readonly headers: Readonly<Record<string, string>>
  readonly #listeners = new Map<string, Set<Listener>>()
  constructor(url: string, headers: Readonly<Record<string, string>>) {
    this.url = url
    this.headers = headers
  }
  addEventListener(type: string, listener: Listener) {
    this.#listeners.set(type, (this.#listeners.get(type) ?? new Set()).add(listener))
  }
  removeEventListener(type: string, listener: Listener) {
    this.#listeners.get(type)?.delete(listener)
  }
  close() {
    this.readyState = 3
  }
  send() {}
  opens() {
    this.readyState = 1
    this.#tell("open", {})
  }
  says(frame: object) {
    this.#tell("message", { data: JSON.stringify(frame) })
  }
  drops() {
    this.readyState = 3
    this.#tell("close", { code: 1006 })
  }
  #tell(type: string, event: object) {
    for (const listener of this.#listeners.get(type) ?? []) listener(event)
  }
}

export const moved = { _tag: "ProjectionChanged", courseId: "meno", seq: 9 }

export const refused = (status: number, body: object = {}) => Response.json(body, { status })

/** A turn's events as Server-Sent Events, all at once. */
export const turnOf = (...events: ReadonlyArray<object>) =>
  new Response(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(""), {
    headers: { "content-type": "text/event-stream" }
  })

const usual: Readonly<Record<string, Answer>> = {
  "POST /oauth/device/code": () => wire.deviceCode,
  "POST /oauth/device/token": () => refused(400, { error: "authorization_pending" }),
  "GET /api/me": () => wire.learner,
  "GET /api/agents": () => wire.agents,
  "GET /api/courses": () => wire.courses,
  "GET /api/reviews/due": () => wire.due,
  "GET /api/courses/meno": () => wire.meno,
  "GET /api/courses/fibers": () => ({ ...wire.meno, courseId: "fibers", title: "Effect fibers" }),
  "GET /api/skills/history": () => wire.history,
  "GET /api/export": () => wire.events,
  "GET /api/catalogue": () => wire.shared,
  "GET /api/courses/meno/sources": () => ({ sources: [wire.source] }),
  "GET /api/courses/meno/sources/meno-text/passage": () => wire.passage,
  "GET /api/courses/meno/stage": () => wire.emptyStage("meno"),
  "GET /api/whoami": () => wire.whoami,
  "GET /api/settings": () => wire.settings,
  "GET /api/tokens": () => ({ tokens: [wire.token] }),
  "GET /api/keys/anthropic": () => ({ configured: false, lastFour: null, updatedAt: null }),
  "GET /api/account/status": () => ({ status: "active", deleteAfter: null })
}

/**
 * A server that answers as usual, except where a test says otherwise. The test may change its answers as it goes.
 * The computer's browser comes with it: `browsed` is what it was asked to open, and with `screen` off it opens nothing.
 */
export const fakeTutor = (answers: Record<string, Answer> = {}) => {
  const asked: Array<Asked> = []
  const browsed: Array<string> = []
  const computer = { screen: true }
  const sockets: Array<FakeSocket> = []
  const http = HttpClient.make((request, url) =>
    Effect.gen(function* () {
      const body = request.body._tag === "Empty" ? "" : yield* Effect.orDie(textOf(request))
      const one: Asked = {
        method: request.method,
        path: url.pathname,
        search: url.searchParams,
        authorization: request.headers["authorization"],
        bookmark: request.headers[BOOKMARK_HEADER],
        body
      }
      asked.push(one)
      const name = `${one.method} ${one.path}`
      const answer = (answers[name] ?? usual[name] ?? (() => refused(404)))(one)
      return HttpClientResponse.fromWeb(request, answer instanceof Response ? answer : Response.json(answer))
    })
  )
  const layer = Layer.mergeAll(
    Layer.succeed(HttpClient.HttpClient, http),
    Layer.succeed(Socket.WebSocketConstructor, (url, options) => {
      const headers = typeof options === "object" && !Array.isArray(options) ? (options.headers ?? {}) : {}
      const socket = new FakeSocket(url, headers)
      sockets.push(socket)
      queueMicrotask(() => socket.opens())
      return socket
    }),
    Layer.succeed(Browser, {
      open: (url) => Effect.sync(() => (computer.screen ? browsed.push(url) > 0 : false))
    })
  )
  const to = (method: string, path: string) => asked.filter((each) => each.method === method && each.path === path)
  return { asked, sockets, layer, answers, to, browsed, computer }
}

const textOf = (request: HttpClientRequest.HttpClientRequest) =>
  Effect.flatMap(HttpClientRequest.toWeb(request), (web) => Effect.promise(() => web.text()))

export type FakeTutor = ReturnType<typeof fakeTutor>
