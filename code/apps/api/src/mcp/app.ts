import { Effect, Layer } from "effect"
import { McpServer } from "effect/ai"
import { WebApp } from "@tutor/core"
import { STAGE_APP_URI } from "@tutor/core/capabilities/stage"

// The MCP App `show_beat` names: a small card in the chat that says what's on the stage and opens the learner's own
// page, where they're signed in and answer. The page itself is fixed. What a tutor wrote arrives as the tool's
// structured result, and only ever becomes text.

/** The type that marks HTML as an MCP App. */
export const APP_MIME_TYPE = "text/html;profile=mcp-app"
const APPS_PROTOCOL = "2026-01-26"

/** JSON that can sit inside a script element: nothing in it can close the element or open a comment. */
export const embeddedJson = (value: unknown): string =>
  JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)

const SCRIPT = `(() => {
  const { origin, protocolVersion } = JSON.parse(document.getElementById("setup").textContent)
  const at = (id) => document.getElementById(id)
  const link = at("open")
  let opensLinks = false
  let calls = 1
  const send = (message) => parent.postMessage({ jsonrpc: "2.0", ...message }, "*")
  const words = (value) => (typeof value === "string" ? value : "")
  const put = (id, value) => {
    at(id).textContent = value
    at(id).hidden = value === ""
  }
  const ourPage = (value) => {
    try {
      const url = new URL(words(value))
      return url.origin === origin ? url.href : origin
    } catch {
      return origin
    }
  }
  const measure = () =>
    send({ method: "ui/notifications/size-changed", params: { height: document.documentElement.offsetHeight } })
  const show = (beat) => {
    if (typeof beat !== "object" || beat === null) return
    put("title", words(beat.title))
    put("captions", (Array.isArray(beat.captions) ? beat.captions : []).map(words).join(" "))
    put("question", words(beat.question))
    link.href = ourPage(beat.url)
    measure()
  }
  link.addEventListener("click", (event) => {
    if (!opensLinks) return
    event.preventDefault()
    send({ id: ++calls, method: "ui/open-link", params: { url: link.href } })
  })
  addEventListener("message", ({ data, source }) => {
    if (source !== parent || typeof data !== "object" || data === null) return
    if (data.id === 1 && data.result) {
      opensLinks = data.result.hostCapabilities?.openLinks !== undefined
      send({ method: "ui/notifications/initialized", params: {} })
      measure()
    }
    if (data.method === "ui/notifications/tool-result") show(data.params?.structuredContent)
    if (data.method === "ui/resource-teardown") send({ id: data.id, result: {} })
  })
  send({
    id: 1,
    method: "ui/initialize",
    params: { protocolVersion, appInfo: { name: "socratic-tutor", version: "1" }, appCapabilities: {} }
  })
})()`

// Colours are the system's own, so the card follows whichever theme the chat is in.
const STYLE = `:root{color-scheme:light dark}
body{font:15px/1.5 system-ui,sans-serif;margin:0;padding:1rem;color:CanvasText;background:Canvas}
p{margin:0 0 .5rem}#title{font-weight:600}#question{font-weight:500}
a{display:inline-block;margin-top:.25rem;padding:.5rem .875rem;border:1px solid currentColor;border-radius:.5rem;color:inherit;text-decoration:none}
a:focus-visible{outline:2px solid currentColor;outline-offset:2px}`

const POLICY = "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'"

/** The card's page, for a site at this origin. */
export const sessionApp = (origin: string): string => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<title>Socratic tutor</title><style>${STYLE}</style></head><body>
<main aria-live="polite"><p id="title">On the stage</p><p id="captions" hidden></p><p id="question" hidden></p>
<a id="open" href="" target="_blank" rel="noopener noreferrer">Open the session</a></main>
<script type="application/json" id="setup">${embeddedJson({ origin, protocolVersion: APPS_PROTOCOL })}</script>
<script>${SCRIPT}</script></body></html>`

/** Registers the card at the address `show_beat` names. It needs nothing from a caller, so it holds nothing of theirs. */
export const SessionApp = Layer.unwrap(
  Effect.map(WebApp, (web) =>
    McpServer.resource({
      uri: STAGE_APP_URI,
      name: "session",
      description: "Shows the beat on the learner's stage, with a link to their session page.",
      mimeType: APP_MIME_TYPE,
      audience: ["user"],
      content: Effect.succeed({
        contents: [
          {
            uri: STAGE_APP_URI,
            mimeType: APP_MIME_TYPE,
            text: sessionApp(new URL(web.url("/")).origin),
            // It loads and calls nothing, so it asks the host for nothing.
            _meta: { ui: { csp: { connectDomains: [], resourceDomains: [] }, prefersBorder: true } }
          }
        ]
      })
    })
  )
)
