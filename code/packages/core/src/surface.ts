import { Context, Effect, Option, Predicate, Schema } from "effect"
import { McpRequestContext } from "effect/ai/McpSchema"
import * as McpServer from "effect/ai/McpServer"
import { covers, type Scope } from "@tutor/capability"
import { CurrentPrincipal } from "./principal.ts"

/** What the calling client can do, as far as it has said. Anything it leaves out counts as no. */
export const SurfaceCapabilities = Schema.Struct({
  protocolVersion: Schema.String,
  transport: Schema.Literals(["mcp-http", "http-api"]),
  clientName: Schema.String,
  clientVersion: Schema.String,
  elicitation: Schema.Struct({ form: Schema.Boolean, url: Schema.Boolean }),
  mcpApps: Schema.Struct({
    supported: Schema.Boolean,
    displayModes: Schema.Array(Schema.String),
    /** Apps the client shows can call tools themselves. */
    appTools: Schema.Boolean
  }),
  tasks: Schema.Boolean,
  events: Schema.Boolean,
  skills: Schema.Boolean,
  files: Schema.Boolean
})
export type SurfaceCapabilities = typeof SurfaceCapabilities.Type

export class CurrentSurface extends Context.Service<CurrentSurface, SurfaceCapabilities>()(
  "@tutor/core/surface/CurrentSurface"
) {}

/** The parts of the MCP Apps capability read here. A client that fills them in wrongly still supports apps. */
const AppsCapability = Schema.Struct({
  displayModes: Schema.optional(Schema.Array(Schema.String)),
  tools: Schema.optional(Schema.Unknown)
})

export const parseSurface = (request: McpRequestContext["Service"]): SurfaceCapabilities => {
  const { elicitation, extensions = {} } = request.clientCapabilities
  // A key sent as null, undefined or false declares nothing: only a value says the client has the extension.
  const declares = (name: string) => {
    const value = extensions[`io.modelcontextprotocol/${name}`]
    return Predicate.isNotNullish(value) && value !== false
  }
  const apps = Schema.decodeUnknownOption(AppsCapability)(extensions["io.modelcontextprotocol/ui"]).pipe(
    Option.getOrElse((): typeof AppsCapability.Type => ({}))
  )
  return {
    protocolVersion: request.protocolVersion,
    transport: "mcp-http",
    clientName: request.clientInfo?.name ?? "unknown",
    clientVersion: request.clientInfo?.version ?? "unknown",
    elicitation: {
      // A bare `elicitation: {}` means forms, which were the only kind before there were two.
      form: elicitation !== undefined && (elicitation.form !== undefined || elicitation.url === undefined),
      url: elicitation?.url !== undefined
    },
    mcpApps: {
      supported: declares("ui"),
      displayModes: apps.displayModes ?? [],
      appTools: apps.tools !== undefined
    },
    tasks: declares("tasks"),
    events: declares("events"),
    skills: declares("skills"),
    files: declares("files")
  }
}

/** Span and log attributes for a surface: the client's name, and its capabilities one by one. */
const describeSurface = (surface: SurfaceCapabilities) => ({
  "mcp.protocol.version": surface.protocolVersion,
  "mcp.client.name": surface.clientName,
  "mcp.client.version": surface.clientVersion,
  "mcp.surface.elicitation.form": surface.elicitation.form,
  "mcp.surface.elicitation.url": surface.elicitation.url,
  "mcp.surface.apps": surface.mcpApps.supported,
  "mcp.surface.apps.display_modes": surface.mcpApps.displayModes.join(","),
  "mcp.surface.apps.tools": surface.mcpApps.appTools,
  "mcp.surface.tasks": surface.tasks,
  "mcp.surface.events": surface.events,
  "mcp.surface.skills": surface.skills,
  "mcp.surface.files": surface.files
})

/** Middleware runs once per tool on tools/list. whoami is always registered, so it stands for the whole listing. */
const PROBE_TOOL = "whoami"

/** Gives a request its `CurrentSurface`, and records what the client supports. */
export const SurfaceMiddleware = McpServer.middleware<{ provides: CurrentSurface }>()((
  effect,
  { method, requestContext, target }
) => {
  const surface = parseSurface(requestContext)
  const attributes = describeSurface(surface)
  const probe =
    method === "tools/list" && target === PROBE_TOOL
      ? Effect.annotateLogs(Effect.logInfo("mcp.surface.probe"), attributes)
      : Effect.void
  return probe.pipe(
    Effect.andThen(Effect.annotateCurrentSpan(attributes)),
    Effect.andThen(Effect.provideService(effect, CurrentSurface, surface))
  )
})

/** What the gate reads from a contract. */
export interface GatedContract {
  readonly contractName: string
  readonly spec: {
    readonly scope: Scope
    readonly mcp?: { readonly visibleWhen?: ((surface: SurfaceCapabilities) => boolean) | undefined } | undefined
  }
}

/**
 * Hides tools the caller's scopes don't cover or the client can't use, when listing and when calling. A tool missing
 * from `contracts` stays hidden.
 */
export const gateVisibility = (contracts: ReadonlyArray<GatedContract>) => {
  const specs = new Map(contracts.map((contract) => [contract.contractName, contract.spec]))
  return McpServer.visibility(({ target }) =>
    Effect.gen(function* () {
      const spec = specs.get(target)
      if (spec === undefined) return false
      const { scopes } = yield* CurrentPrincipal
      const surface = yield* CurrentSurface
      return covers(scopes, spec.scope) && (spec.mcp?.visibleWhen?.(surface) ?? true)
    })
  )
}
