import "@tutor/design-system/tutor.css"
import "@tutor/ui/ui.css"
import "@tutor/ui/dashboard.css"
import "@tutor/ui/session-stage.css"
import "@tutor/ui/account.css"
import "@tutor/ui/corpus.css"
import "@tutor/ui/media.css"
import "./app.css"
import { DateTime, Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import * as Socket from "effect/socket/Socket"
import { Router } from "effect/ui"
import { BrowserHost, BrowserRouter } from "effect/ui/html"
import { App, type PageNeeds } from "./App.ts"
import { AppRoute } from "./routes.ts"
import { savedLook, showLook } from "./services/appearance.ts"
import { Bookmark } from "@tutor/client/bookmark"
import { layerBookmarkedHttp } from "./services/bookmarkedHttp.ts"

// The browser entry provides only platform Layers. Every page gets this one HttpClient, so they share one bookmark.
const HttpLive = layerBookmarkedHttp.pipe(
  Layer.provide([FetchHttpClient.layer, Bookmark.layer(() => globalThis.sessionStorage)])
)

const DevToolsLive = import.meta.env.DEV
  ? Layer.unwrap(
      Effect.map(
        Effect.promise(() => import("./devtools.ts")),
        (dev) => dev.DevToolsLive
      )
    )
  : Layer.empty

/** App.ts hands the shell pages whose needs it can't type, so `satisfies` checks here that they're all provided. */
const PlatformLive = Layer.mergeAll(
  BrowserRouter.layer({ routes: AppRoute }),
  HttpLive,
  DateTime.layerCurrentZoneLocal,
  Socket.layerWebSocketConstructorGlobal
) satisfies Layer.Layer<PageNeeds>

export const Main = Layer.suspend(() => {
  const root = document.getElementById("app")
  if (root === null) throw new Error("index.html has no #app element to mount on")
  // The look this browser keeps goes on before the first paint, so a dark theme never flashes light.
  showLook(
    document.documentElement,
    savedLook(() => globalThis.localStorage)
  )
  return BrowserHost.mount(App, Router.props(AppRoute), root)
}).pipe(Layer.provide([PlatformLive, DevToolsLive]))

Main.pipe(Layer.launch, Effect.runFork)
