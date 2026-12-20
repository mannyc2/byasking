import "@tutor/design-system/tutor.css"
import "@tutor/ui/ui.css"
import "./app.css"
import { DateTime, Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import * as Socket from "effect/socket/Socket"
import { Router } from "effect/ui"
import { BrowserHost, BrowserRouter } from "effect/ui/html"
import { App } from "./App.ts"
import { AppRoute } from "./routes.ts"
import { Bookmark, layerBookmarkedHttp } from "./services/Bookmark.ts"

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

export const Main = Layer.suspend(() => {
  const root = document.getElementById("app")
  if (root === null) throw new Error("index.html has no #app element to mount on")
  return BrowserHost.mount(App, Router.props(AppRoute), root)
}).pipe(
  Layer.provide([
    BrowserRouter.layer({ routes: AppRoute }),
    HttpLive,
    DateTime.layerCurrentZoneLocal,
    Socket.layerWebSocketConstructorGlobal,
    DevToolsLive
  ])
)

Main.pipe(Layer.launch, Effect.runFork)
