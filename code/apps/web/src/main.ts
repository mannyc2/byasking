import "@tutor/design-system/tutor.css"
import "./session/session.css"
import { Effect, Layer } from "effect"
import { FetchHttpClient } from "effect/http"
import * as Socket from "effect/socket/Socket"
import { BrowserHost } from "effect/ui/html"
import { Home } from "./pages/Home.ts"
import { sessionCourse } from "./route.ts"
import { SessionStage } from "./session/SessionStage.web.ts"

// The browser entry provides only platform Layers.
export const Main = Layer.suspend(() => {
  const root = document.getElementById("app")!
  const courseId = sessionCourse(window.location.pathname)
  return courseId === null ? BrowserHost.mount(Home, {}, root) : BrowserHost.mount(SessionStage, { courseId }, root)
})

Main.pipe(Layer.provide([FetchHttpClient.layer, Socket.layerWebSocketConstructorGlobal]), Layer.launch, Effect.runFork)
