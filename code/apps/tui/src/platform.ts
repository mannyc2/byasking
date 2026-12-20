/** The outside world on a computer: the network, the config directory, the clock's zone, random ids and a browser. */
// One module at a time: the package's index also loads its Redis client, which isn't installed.
import * as NodeServices from "@effect/platform-node/NodeServices"
import * as NodeSocket from "@effect/platform-node/NodeSocket"
import { DateTime, Layer } from "effect"
import { SecureRandom } from "effect/crypto"
import { FetchHttpClient } from "effect/http"
import { Browser } from "./browser.ts"
import { KeptFiles, Server } from "./config.ts"
import { Exports } from "./exportData.ts"

export const PlatformLive = Layer.mergeAll(
  FetchHttpClient.layer,
  SecureRandom.layerWebCrypto,
  // The socket's handshake carries the token in a header, which only Node's own constructor can send.
  NodeSocket.layerWebSocketConstructor,
  DateTime.layerCurrentZoneLocal,
  Server.layer,
  KeptFiles.layer,
  Exports.layer,
  Browser.layer
).pipe(Layer.provideMerge(NodeServices.layer))
