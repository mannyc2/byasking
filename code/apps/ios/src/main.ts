/**
 * The app, as one Layer over the platform. The entry module hands it the
 * phone's own pieces (the Keychain, React Native's networking, its
 * WebSocket); tests hand it memory and fakes, and run the same app.
 */
import { NativeApp, NativeRouter } from "@effect/ui-native"
import { AppState } from "@effect/ui-native/kit"
import { ApiClient } from "@tutor/core/client"
import { DateTime, Layer } from "effect"
import type { HttpClient } from "effect/http"
import type { Socket } from "effect/socket"
import type { AudioPlayer } from "@tutor/media"
import { RouterStack } from "effect/ui"
import { IosApp } from "./App.ts"
import { DEEP_LINK_PREFIXES, IosRoute } from "./routes.ts"
import { Auth, Network, TokenVault } from "./services/auth.ts"
import { layerAuthenticated } from "./services/authHttp.ts"
import type { Haptics } from "./services/haptics.ts"
import { Outbox } from "./services/outbox.ts"
import type { Preferences, SecureStore } from "./services/storage.ts"

/** What the phone, or a test, gives the app. */
export type Platform = {
  /** The HttpClient that reaches the network: React Native's, or a fake API. */
  readonly http: Layer.Layer<HttpClient.HttpClient>
  /** Where the bearer is kept: the Keychain, or memory. */
  readonly vault: Layer.Layer<SecureStore>
  /** Where the look, the reader's marks and held writes are kept. */
  readonly preferences: Layer.Layer<Preferences>
  readonly haptics: Layer.Layer<Haptics>
  /** How the live connection is opened. */
  readonly sockets: Layer.Layer<Socket.WebSocketConstructor>
  /** What plays the tutor's voice: the linked native module, the silent clock, or a test's log. */
  readonly audio: Layer.Layer<AudioPlayer>
}

/**
 * Every service the screens share, built once: one bearer, one client for
 * the API, one network signal, one outbox, one router.
 */
export const layerServices = (platform: Platform) => {
  const auth = Auth.layer.pipe(Layer.provide(TokenVault.layer), Layer.provide(platform.vault))
  const shared = Layer.mergeAll(
    auth,
    Network.layer,
    platform.vault,
    platform.preferences,
    platform.haptics,
    platform.sockets,
    platform.audio
  )
  const api = ApiClient.layer.pipe(Layer.provideMerge(layerAuthenticated(platform.http)), Layer.provideMerge(shared))
  return Layer.mergeAll(
    Outbox.layer.pipe(Layer.provideMerge(api)),
    Network.layerConnectivity.pipe(Layer.provide(Network.layer)),
    NativeRouter.layer({ routes: IosRoute, prefixes: DEEP_LINK_PREFIXES }),
    AppState.layerVisibility,
    DateTime.layerCurrentZoneLocal
  )
}

/** The app on the surface native starts, at the route the launch link names, or Today. */
export const layerApp = (platform: Platform) =>
  NativeApp.mount(IosApp, RouterStack.props(IosRoute)).pipe(Layer.provide(layerServices(platform)))
