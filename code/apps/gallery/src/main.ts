import "@tutor/design-system/tutor.css"
import "./gallery.css"
import { Effect, Layer } from "effect"
import { Router } from "effect/ui"
import { BrowserHost, BrowserRouter } from "effect/ui/html"
import { GalleryBridge } from "./core/protocol.ts"
import { GalleryRoute } from "./core/routes.ts"
import { Gallery } from "./shell/Gallery.ts"

const DevToolsLive = import.meta.env.DEV
  ? Layer.unwrap(
      Effect.map(
        Effect.promise(() => import("./devtools.ts")),
        (dev) => dev.DevToolsLive
      )
    )
  : Layer.empty

Layer.suspend(() => {
  const root = document.getElementById("app")
  if (root === null) throw new Error("index.html has no #app element to mount on")
  return BrowserHost.mount(Gallery, Router.props(GalleryRoute), root)
}).pipe(
  Layer.provide([BrowserRouter.layer({ routes: GalleryRoute }), GalleryBridge.layerBrowser, DevToolsLive]),
  Layer.launch,
  Effect.runFork
)
