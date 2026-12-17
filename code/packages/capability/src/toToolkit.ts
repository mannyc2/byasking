import { Effect, Layer, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import type { AnyContract } from "./contract.ts"
import type { Capability } from "./implement.ts"

/**
 * What a tool failure looks like on the wire: the error's tag, the words the agent reads, and its fields.
 * Internals (causes, stacks) never cross. `describe` turns a typed failure into `<what>. <why>. Fix: <step>`.
 */
export class ToolError extends Schema.TaggedError<ToolError>()("ToolError", {
  error: Schema.String,
  message: Schema.String,
  details: Schema.Record(Schema.String, Schema.Unknown)
}) {}

export type Describe = (failure: { readonly _tag: string }) => string

// McpServer needs an object-rooted input schema; a contract with no fields becomes Tool.EmptyParams.
const parametersOf = (input: Schema.Top): Schema.Top =>
  "fields" in input && Object.keys((input as unknown as { fields: object }).fields).length === 0 ? Tool.EmptyParams : input

const toolOf = (contract: AnyContract, dependencies: ReadonlyArray<any>) =>
  Tool.make(contract.name, {
    description: contract.description,
    parameters: parametersOf(contract.input),
    success: contract.output,
    failure: ToolError,
    dependencies: dependencies as Array<any>
  })
    .annotate(Tool.Title, contract.annotations.title)
    .annotate(Tool.Readonly, contract.annotations.readOnly)
    .annotate(Tool.Destructive, contract.annotations.destructive ?? false)
    .annotate(Tool.Idempotent, contract.annotations.idempotent ?? false)
    .annotate(Tool.OpenWorld, contract.annotations.openWorld ?? false)

const toToolError = (contract: AnyContract, describe: Describe) => (failure: unknown) =>
  Effect.gen(function*() {
    const tagged = failure as { readonly _tag: string }
    const encoded = yield* Schema.encodeUnknownEffect(contract.failure)(failure).pipe(Effect.orDie)
    const { _tag, ...details } = encoded as Record<string, unknown>
    return yield* Effect.fail(new ToolError({ error: tagged._tag, message: describe(tagged), details }))
  })

/**
 * MCP tools from capabilities. `dependencies` are the per-request services handlers read (the caller's principal and
 * their store); McpServer turns them into request markers the HTTP router provides after authentication.
 */
export const toToolkit = <const Caps extends ReadonlyArray<Capability<any, any>>>(
  capabilities: Caps,
  options: { readonly describe: Describe; readonly dependencies: ReadonlyArray<any> }
) => {
  const tools = capabilities.map((c) => toolOf(c.contract, options.dependencies))
  const toolkit = Toolkit.make(...tools) as unknown as Toolkit.Toolkit<Record<string, Tool.Any>>
  const handlers: Record<string, (input: unknown) => Effect.Effect<unknown, ToolError, unknown>> = {}
  for (const c of capabilities) {
    handlers[c.contract.name] = (input) => c.handle(input).pipe(Effect.catch(toToolError(c.contract, options.describe)))
  }
  const layer = (toolkit as any).toLayer(handlers) as Layer.Layer<never>
  return { toolkit, layer, tools }
}
