import { TestDevice } from "@effect/ui-native/testing"
import { Effect, Layer } from "effect"
import { HttpClient, HttpClientError, HttpClientResponse } from "effect/http"
import * as Socket from "effect/socket/Socket"
import { Router, RouterStack } from "effect/ui"
import { Locator, Play, TestHost } from "effect/ui/testing"
import { IosApp } from "../../src/App.ts"
import { DeviceRegion } from "../../src/services/ageGate.ts"
import { layerServices } from "../../src/main.ts"
import { type IosRoute, IosRoute as Routes } from "../../src/routes.ts"
import { AudioLog } from "../../src/services/audio.ts"
import { HapticLog } from "../../src/services/haptics.ts"
import { Preferences, SecureStore } from "../../src/services/storage.ts"

/** A personal token as Settings mints them. */
export const TOKEN = "stp_0123456789abcdefghijklmnop"
export const BOOKMARK = "00000001-0000000a"

/** What one request answers: a response, an effect that gives one when the test is ready, or no answer at all. */
export type Answer = Response | Effect.Effect<Response> | "offline"

export type Sent = {
  readonly path: string
  readonly method: string
  readonly headers: Readonly<Record<string, string | undefined>>
  readonly body: string | undefined
}

/** Answers one request. `bearer` is the token it came with, for a test where the phone changes tokens. */
export type Answers = (url: URL, method: string, body: string | undefined, bearer: string | undefined) => Answer

/** The API Worker as the phone reaches it: answers by path, and a record of each request. */
export const fakeApi = (answer: Answers) => {
  const requests: Array<Sent> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.suspend(() => {
        const body = request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : undefined
        requests.push({ path: url.pathname, method: request.method, headers: request.headers, body })
        const bearer = request.headers["authorization"]?.replace(/^Bearer /, "")
        const answered = answer(url, request.method, body, bearer)
        if (answered === "offline") {
          const reason = new HttpClientError.TransportError({ request, description: "offline" })
          return Effect.fail(new HttpClientError.HttpClientError({ reason }))
        }
        return Effect.map(Effect.isEffect(answered) ? answered : Effect.succeed(answered), (response) =>
          HttpClientResponse.fromWeb(request, response)
        )
      })
    )
  )
  const sent = (path: string) => requests.filter((request) => request.path === path)
  return { layer, requests, sent, count: (path: string) => sent(path).length }
}

/** The server doesn't know the token, or there was none. */
export const signedOut = () => Response.json({ _tag: "SignedOut" }, { status: 401 })

/** No answer at all: the phone is offline. */
export const unreachable: Answer = "offline"

type Listener = Parameters<Socket.WebSocketLike["addEventListener"]>[1]

/** The phone's end of a WebSocket, with the test as the server. */
export class FakeSocket implements Socket.WebSocketLike {
  readyState = 0
  readonly url: string
  readonly sent: Array<string> = []
  readonly #listeners = new Map<string, Set<Listener>>()
  constructor(url: string) {
    this.url = url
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
  send(data: string) {
    this.sent.push(data)
  }
  opens() {
    this.readyState = 1
    this.#tell("open", {})
  }
  says(frame: unknown) {
    this.#tell("message", { data: typeof frame === "string" ? frame : JSON.stringify(frame) })
  }
  drops(code = 1006) {
    this.readyState = 3
    this.#tell("close", { code })
  }
  #tell(type: string, event: object) {
    for (const listener of this.#listeners.get(type) ?? []) listener(event)
  }
}

export const fakeSockets = (dialled: (socket: FakeSocket) => void = (socket) => socket.opens()) => {
  const sockets: Array<FakeSocket> = []
  const layer = Layer.succeed(Socket.WebSocketConstructor, (url: string) => {
    const socket = new FakeSocket(url)
    sockets.push(socket)
    // The server answers once the app has listened.
    queueMicrotask(() => dialled(socket))
    return socket
  })
  return { layer, sockets }
}

type Phone = {
  /** The bearer already in the Keychain, or none. */
  readonly token?: string | undefined
  readonly answer: Answers
  readonly dialled?: (socket: FakeSocket) => void
  /** Preferences already kept, by key. */
  readonly saved?: Record<string, string>
  /** The region the phone is set to. */
  readonly region?: string | undefined
}

/** What `index.ts` gives the app, with memory for the Keychain, a fake API and scripted sockets, on a simulated iPhone. */
export const phone = ({ answer, dialled, region = "GB", saved = {}, token }: Phone) => {
  const api = fakeApi(answer)
  const { layer: sockets, sockets: dialledSockets } = fakeSockets(dialled)
  const preferences = Preferences.layerMemory(saved)
  const services = layerServices({
    http: api.layer,
    vault: SecureStore.layerMemory(token === undefined ? {} : { bearer: token }),
    preferences,
    haptics: HapticLog.layer,
    sockets,
    audio: AudioLog.layer
  })
  const layer = Layer.mergeAll(services, HapticLog.layer, AudioLog.layer, Layer.succeed(DeviceRegion, region)).pipe(
    Layer.provideMerge(Layer.merge(TestHost.layer(), TestDevice.layer("ios")))
  )
  return { api, sockets: dialledSockets, layer }
}

export const openApp = Play.make(IosApp, RouterStack.props(Routes))

export const goTo = (route: IosRoute) => Effect.flatMap(Router.Router, (router) => router.push(route))

/** A view by its accessibility label. */
export const named = (name: string) =>
  Locator.make(`view named ${JSON.stringify(name)}`, (root) =>
    Locator.elements(root).filter((node) => node.props?.["accessibilityLabel"] === name)
  )

/** A view by its accessibility role and label, as VoiceOver reads it. */
export const role = (kind: string, name: string) =>
  Locator.make(`${kind} named ${JSON.stringify(name)}`, (root) =>
    Locator.elements(root).filter(
      (node) =>
        (node.props?.["role"] ?? node.props?.["accessibilityRole"]) === kind &&
        node.props?.["accessibilityLabel"] === name
    )
  )

export const button = (name: string) => role("button", name)
export const tab = (name: string) => role("tab", name)
