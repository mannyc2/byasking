import { Effect, Layer } from "effect"
import { HttpClient, HttpClientResponse } from "effect/http"

/** One content block of a scripted model reply. */
export type ModelBlock =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "tool_use"; readonly id: string; readonly name: string; readonly input: unknown }

/** One call that reached the model: the key it carried and what it sent. */
export interface ModelCall {
  readonly key: string | null
  readonly body: string
}

const SSE_HEADERS = { "content-type": "text/event-stream" }

/** One server-sent event of the Messages API, by its type. */
type SseEvent = { readonly type: string } & Record<string, unknown>

/** A content block's three events: it starts, its one delta, it stops. */
const blockEvents = (block: ModelBlock, index: number): ReadonlyArray<SseEvent> =>
  block.type === "text"
    ? [
        { type: "content_block_start", index, content_block: { type: "text", text: "" } },
        { type: "content_block_delta", index, delta: { type: "text_delta", text: block.text } },
        { type: "content_block_stop", index }
      ]
    : [
        {
          type: "content_block_start",
          index,
          content_block: { type: "tool_use", id: block.id, name: block.name, input: {} }
        },
        {
          type: "content_block_delta",
          index,
          delta: { type: "input_json_delta", partial_json: JSON.stringify(block.input) }
        },
        { type: "content_block_stop", index }
      ]

/** The tokens a model call reports it used. */
export interface ModelUsage {
  readonly input: number
  readonly output: number
}

/** A reply as Anthropic's Messages API streams it. */
const streamed = (blocks: ReadonlyArray<ModelBlock>, usage: ModelUsage) => {
  const events: ReadonlyArray<SseEvent> = [
    {
      type: "message_start",
      message: {
        id: "msg_e2e",
        type: "message",
        role: "assistant",
        model: "claude-e2e",
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: usage.input, output_tokens: 1 }
      }
    },
    ...blocks.flatMap(blockEvents),
    {
      type: "message_delta",
      delta: { stop_reason: blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", stop_sequence: null },
      usage: { output_tokens: usage.output }
    },
    { type: "message_stop" }
  ]
  return new Response(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""), {
    headers: SSE_HEADERS
  })
}

/** The same reply whole, for a call that didn't ask for a stream: the structured ones. */
const whole = (blocks: ReadonlyArray<ModelBlock>, usage: ModelUsage) =>
  Response.json({
    id: "msg_e2e",
    type: "message",
    role: "assistant",
    model: "claude-e2e",
    content: blocks,
    stop_reason: blocks.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn",
    stop_sequence: null,
    usage: { input_tokens: usage.input, output_tokens: usage.output }
  })

/** A page Stripe hands back for the learner to go to, checkout or portal. */
export const STRIPE_PAGE = "https://checkout.stripe.com/c/pay/cs_e2e"

/**
 * The world outside, over HTTP: Anthropic's Messages API, answering each call with what `script` says, reporting the
 * tokens `usage` says, keeping the key it was called with and refusing any revoked one; Stripe, which opens a page for
 * every session asked for; and Turnstile, which passes everyone.
 */
export const outsideWorld = (
  script: (call: ModelCall, n: number) => ReadonlyArray<ModelBlock>,
  usage: (call: ModelCall, n: number) => ModelUsage = () => ({ input: 10, output: 5 })
) => {
  const calls: Array<ModelCall> = []
  /** What was asked of Stripe: the path and the form it was sent. */
  const stripe: Array<{ readonly path: string; readonly form: URLSearchParams }> = []
  const layer = Layer.succeed(
    HttpClient.HttpClient,
    HttpClient.make((request, url) =>
      Effect.sync(() => {
        const body = request.body._tag === "Uint8Array" ? new TextDecoder().decode(request.body.body) : ""
        const headers = new Headers(request.headers)
        const answer =
          url.hostname === "api.anthropic.com"
            ? model(headers, body)
            : url.hostname === "api.stripe.com"
              ? (stripe.push({ path: url.pathname, form: new URLSearchParams(body) }),
                Response.json({ id: "cs_e2e", url: STRIPE_PAGE }))
              : Response.json({ success: true })
        return HttpClientResponse.fromWeb(request, answer)
      })
    )
  )
  const model = (headers: Headers, body: string) => {
    const call = { key: headers.get("x-api-key"), body }
    calls.push(call)
    // Anthropic refuses a key that has been revoked before it reads a word.
    if (call.key?.includes("revoked") === true) {
      return Response.json(
        { type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } },
        { status: 401 }
      )
    }
    const answer = body.includes('"stream":true') ? streamed : whole
    return answer(script(call, calls.length), usage(call, calls.length))
  }
  return { layer, calls, stripe }
}
