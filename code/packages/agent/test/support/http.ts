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
