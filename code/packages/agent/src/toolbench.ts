/**
 * The hosted tools, ready for a turn. A drawing or a lookup that fails is answered to the model, as MCP answers it to
 * any other agent, so a refused diagram costs a round and not the learner's whole turn.
 */
import { Effect, Stream } from "effect"
import { AiError, type Tool, type Toolkit } from "effect/ai"
import { agentTools, RECOVERABLE, talkTools } from "./tools.ts"

/** What the model reads of a failure: its tag and its message, which says how to fix it. */
const answerOf = (error: unknown) => {
  if (AiError.isAiError(error)) return { error: error.reason._tag, message: error.message }
  const tagged = typeof error === "object" && error !== null && "_tag" in error ? String(error._tag) : "ToolFailed"
  return { error: tagged, message: error instanceof Error ? error.message : "The tool failed. Fix: go on without it." }
}

/** The toolkit with its recoverable tools answering their failures. */
const recovering = <Tools extends Record<string, Tool.Any>>(
  bench: Toolkit.WithHandler<Tools>
): Toolkit.WithHandler<Tools> => ({
  tools: bench.tools,
  handle: (name, params, callId, options) => {
    const run = bench.handle(name, params, callId, options)
    if (!RECOVERABLE.has(String(name))) return run
    type Failure = Tool.FailureResult<Tools[typeof name]>
    const answer = (error: Failure | AiError.AiError) =>
      Stream.succeed({ result: error as Failure, encodedResult: answerOf(error), isFailure: true, preliminary: false })
    return run.pipe(
      Effect.map(Stream.catch(answer)),
      Effect.catch((error) => Effect.succeed(answer(error)))
    )
  }
})

/** For an agent that only talks. */
export const talkBench = talkTools

/** For an agent with a stage. */
export const stageBench = Effect.map(agentTools, recovering)
