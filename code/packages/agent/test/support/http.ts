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

/** A streamed reply from the same API: one block, then why it stopped. */
const streamed = (block: object, delta: object, stop_reason: string) => {
  const message = { id: "msg_test", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [] }
  const events = [
    {
      type: "message_start",
      message: { ...message, stop_reason: null, stop_sequence: null, usage: { input_tokens: 12, output_tokens: 1 } }
    },
    { type: "content_block_start", index: 0, content_block: block },
    { type: "content_block_delta", index: 0, delta },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: 3 } },
    { type: "message_stop" }
  ]
  const body = events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join("")
  return new Response(body, { headers: { "content-type": "text/event-stream" } })
}

export const streamedText = (text: string) =>
  streamed({ type: "text", text: "" }, { type: "text_delta", text }, "end_turn")

export const streamedCall = (name: string) =>
  streamed(
    { type: "tool_use", id: "toolu_1", name, input: {} },
    { type: "input_json_delta", partial_json: "{}" },
    "tool_use"
  )
