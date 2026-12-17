/** Browser entry: adopt the server-rendered reference page. */
import { Effect, Layer } from "effect"
import { HtmlHydrate } from "effect/ui/html"
import { ReferencePage } from "./ReferencePage.ts"

const state = JSON.parse(document.getElementById("state")!.textContent!)
Layer.launch(HtmlHydrate.hydrate(ReferencePage, {}, document.getElementById("app")!, state)).pipe(Effect.runFork)
