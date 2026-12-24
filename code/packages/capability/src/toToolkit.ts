import { Effect, type Layer } from "effect"
import type * as Tool from "effect/ai/Tool"
import * as Toolkit from "effect/ai/Toolkit"
import type { Implementations, Runnable } from "./contract.ts"

/** A contract that is an MCP tool. */
export interface ToolContract extends Runnable {
  readonly tool: Tool.Any
  readonly spec: Runnable["spec"] & { readonly mcp: { readonly exposed: true } }
}

/** MCP tools from contracts, with a layer that answers each one by running its capability. */
export const toToolkit = <const C extends ToolContract>(contracts: ReadonlyArray<C>) => {
  const tools = contracts.map((contract): C["tool"] => contract.tool)
  const toolkit = Toolkit.make(...tools)
  // A handler is stored under its tool. So a toolkit of the same tools, typed openly, takes them all as one record.
  const open = Toolkit.make(...contracts.map((contract): Tool.Any => contract.tool))
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- `Tool.Any` leaves its handler's services as `any`
  const layer: Layer.Layer<Tool.HandlersFor<Toolkit.Tools<typeof toolkit>>, never, Implementations<C>> = open.toLayer(
    Effect.gen(function* () {
      const runs = new Map<string, Effect.Success<Runnable["service"]>>()
      for (const contract of contracts) runs.set(contract.contractName, yield* contract.service)
      return Object.fromEntries(runs)
    })
  )
  return { toolkit, layer, tools }
}
