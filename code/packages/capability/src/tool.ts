import { Schema } from "effect"
import * as McpSchema from "effect/ai/McpSchema"
import type * as Prompt from "effect/ai/Prompt"
import * as Tool from "effect/ai/Tool"
import type { Annotations, AnyKey } from "./contract.ts"

/** A contract's failure schema: its declared errors, and `InputRequired` too when it asks the learner things. */
export type FailureOf<E extends ReadonlyArray<Schema.Top>, Elicits extends boolean> = Schema.Union<
  Elicits extends true ? readonly [...E, typeof McpSchema.InputRequired] : E
>

// The signature says which members the union has; the body builds exactly those.
function failureOf<E extends ReadonlyArray<Schema.Top>, Elicits extends boolean>(
  errors: E,
  elicits: Elicits | undefined
): FailureOf<E, Elicits>
function failureOf(errors: ReadonlyArray<Schema.Top>, elicits: boolean | undefined) {
  return Schema.Union(elicits === true ? [...errors, McpSchema.InputRequired] : errors)
}

interface ToolSpec<
  I extends Schema.Top,
  O extends Schema.Top,
  E extends ReadonlyArray<Schema.Top>,
  D extends ReadonlyArray<AnyKey>,
  Elicits extends boolean
> {
  readonly description: string
  readonly input: I
  readonly output: O
  readonly errors: E
  readonly annotations: Annotations
  readonly dependencies: D
  readonly mcp?:
    | {
        readonly meta?: Readonly<Record<string, unknown>> | undefined
        readonly usesElicitation?: Elicits | undefined
        readonly toModelOutput?: ((output: O["Type"]) => ReadonlyArray<Prompt.ToolModelOutputPart>) | undefined
      }
    | undefined
}

/**
 * A contract as a tool. Its errors stay its own: McpServer reads their message, their tag and `InputRequired` itself.
 */
export const toolOf = <
  const Name extends string,
  I extends Schema.Top,
  O extends Schema.Top,
  E extends ReadonlyArray<Schema.Top>,
  D extends ReadonlyArray<AnyKey>,
  Elicits extends boolean
>(
  name: Name,
  spec: ToolSpec<I, O, E, D, Elicits>
) => {
  const tool = Tool.make(name, {
    description: spec.description,
    parameters: spec.input,
    success: spec.output,
    failure: failureOf(spec.errors, spec.mcp?.usesElicitation),
    dependencies: [...spec.dependencies],
    toModelOutput: spec.mcp?.toModelOutput
  })
    .annotate(Tool.Title, spec.annotations.title)
    .annotate(Tool.Readonly, spec.annotations.readOnly)
    .annotate(Tool.Destructive, spec.annotations.destructive ?? false)
    .annotate(Tool.Idempotent, spec.annotations.idempotent ?? false)
    .annotate(Tool.OpenWorld, spec.annotations.openWorld ?? false)
  // Only a tool with something to say gets `_meta`, so the others list without an empty one.
  const meta = spec.mcp?.meta
  return meta === undefined ? tool : tool.annotate(Tool.Meta, meta)
}
