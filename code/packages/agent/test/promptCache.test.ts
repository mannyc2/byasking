import { describe, expect } from "@effect/vitest"
import { AnthropicClient, AnthropicLanguageModel } from "@effect/ai-anthropic"
import { Effect, Layer, Redacted, Schema } from "effect"
import { fakeHttp } from "../../domain/test/fakeHttp.ts"
import { testOver } from "../../domain/test/effectTest.ts"
import { reply, streamedCall, streamedText } from "./support/http.ts"
import { staged, StageLearner } from "./support/stage.ts"
import { turn } from "./support/turns.ts"
import { course, openSession } from "./support/world.ts"

const Mark = Schema.optional(Schema.NullOr(Schema.Struct({ type: Schema.String })))
const Request = Schema.fromJsonString(
  Schema.Struct({
    cache_control: Mark,
    system: Schema.Array(Schema.Struct({ text: Schema.String, cache_control: Mark }))
  })
)
const MARKED = { type: "ephemeral" }

const test = testOver(StageLearner)

describe("what the hosted tutor caches", () => {
  test("the instructions every learner shares, and the talk, but not a call that comes once", function* () {
    const answers = [streamedCall("list_courses"), streamedText("What is true AND false?")]
    const http = fakeHttp((_, nth) => answers[nth - 1] ?? reply("{}"))
    const provider = AnthropicLanguageModel.model("claude-haiku-5-5", { max_tokens: 100 }).pipe(
      Layer.provide(AnthropicClient.layer({ apiKey: Redacted.make("sk-ant-test") })),
      Layer.provide(http.layer)
    )
    const sessionId = yield* openSession
    const world = yield* staged(sessionId, {}, { provider })
    yield* turn("Teach me logic.", sessionId).pipe(Effect.provide(world.layer))

    const sent = yield* Effect.forEach(http.requests, ({ body }) => Schema.decodeEffect(Request)(body))
    // Two rounds of the talk, then the drawing.
    expect(sent.map((request) => request.cache_control ?? null)).toEqual([MARKED, MARKED, null])
    for (const { system } of sent.slice(0, 2)) {
      expect(system.map((block) => block.cache_control ?? null)).toEqual([MARKED, null])
      // What differs between learners stays out of the shared part, or no two of them would share it.
      expect(system[0]?.text).not.toContain(sessionId)
      expect(system[0]?.text).not.toContain(course)
      expect(system[1]?.text).toContain(sessionId)
    }
  })
})
