import "@tutor/design-system/tutor.css"
import "@tutor/ui/ui.css"
import "@tutor/ui/dashboard.css"
import "@tutor/ui/session-stage.css"
import "@tutor/ui/account.css"
import "@tutor/ui/corpus.css"
import "@tutor/ui/media.css"
import "./frame.css"
import { Effect, Layer } from "effect"
import { BrowserHost } from "effect/ui/html"
import { GalleryBridge } from "./core/protocol.ts"
import { FramePage, framePageProps } from "./frame/FramePage.ts"

Layer.suspend(() => {
  const root = document.getElementById("frame")
  if (root === null) throw new Error("frame.html has no #frame element to mount on")
  return BrowserHost.mount(FramePage, framePageProps, root)
}).pipe(Layer.provide(GalleryBridge.layerBrowser), Layer.launch, Effect.runFork)
