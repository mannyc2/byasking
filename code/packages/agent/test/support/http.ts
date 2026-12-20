import { Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"

export interface Sent {
  readonly url: string
  readonly headers: Headers
  readonly body: string
}

/** An HttpClient that answers from a function and remembers what it was asked. */
export const fakeHttp = (answer: (request: Request) => Response) => {
  const requests: Array<Sent> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.sync(() => {
        const body = request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : ""
        const headers = new Headers(request.headers)
        requests.push({ url: url.toString(), headers, body })
        return HttpClientResponse.fromWeb(request, answer(new Request(url, { method: request.method, headers })))
      })
    )
  )
  return { layer, requests }
}

/** What Anthropic answers to a key it doesn't know. */
export const unauthorized = () =>
  Response.json(
    { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } },
    { status: 401 }
  )

/** A plain reply from Anthropic's Messages API. */
export const reply = (text: string) =>
  Response.json({
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: "claude-haiku-5-5",
    content: [{ type: "text", text }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 12, output_tokens: 3 }
  })
