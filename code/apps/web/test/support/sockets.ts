import { Layer } from "effect"
import * as Socket from "effect/socket/Socket"

type Listener = Parameters<Socket.WebSocketLike["addEventListener"]>[1]

/** The browser's end of a WebSocket, with the test as the server. Nothing leaves the process. */
export class FakeSocket implements Socket.WebSocketLike {
  readyState = 0
  readonly url: string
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
  send() {}
  opens() {
    this.readyState = 1
    this.#tell("open", {})
  }
  says(frame: unknown) {
    this.#tell("message", { data: typeof frame === "string" ? frame : JSON.stringify(frame) })
  }
  errors() {
    this.#tell("error", {})
  }
  drops(code = 1006) {
    this.readyState = 3
    this.#tell("close", { code })
  }
  #tell(type: string, event: object) {
    for (const listener of this.#listeners.get(type) ?? []) listener(event)
  }
}

/** Every socket the page dials, in order. They open at once unless `dialled` does something else. */
export const fakeSockets = (dialled: (socket: FakeSocket) => void = (socket) => socket.opens()) => {
  const sockets: Array<FakeSocket> = []
  const layer = Layer.succeed(Socket.WebSocketConstructor, (url) => {
    const socket = new FakeSocket(url)
    sockets.push(socket)
    dialled(socket)
    return socket
  })
  return { layer, sockets }
}
