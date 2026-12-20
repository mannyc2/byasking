import { describe, expect, it } from "@effect/vitest"
import { Effect, Logger, References } from "effect"
import { McpSchema } from "effect/ai"
import { parseSurface } from "../src/index.ts"
import { bothModes, connect, everything } from "./world.ts"

type Capabilities = ConstructorParameters<typeof McpSchema.ClientCapabilities>[0]
const surfaceOf = (capabilities: Capabilities) =>
  parseSurface({
    clientId: 1,
    protocolVersion: "2026-07-28",
    clientCapabilities: new McpSchema.ClientCapabilities(capabilities)
  })

describe("parseSurface", () => {
  it("counts what a client leaves out as no", () => {
    expect(surfaceOf({})).toEqual({
      protocolVersion: "2026-07-28",
      transport: "mcp-http",
      clientName: "unknown",
      clientVersion: "unknown",
      elicitation: { form: false, url: false },
      mcpApps: { supported: false, displayModes: [], appTools: false },
      tasks: false,
      events: false,
      skills: false,
      files: false
    })
  })
  it("reads the extensions a client declares", () => {
    const surface = surfaceOf({
      elicitation: { url: {} },
      extensions: {
        "io.modelcontextprotocol/ui": { displayModes: ["inline", "fullscreen"], tools: {} },
        "io.modelcontextprotocol/tasks": {},
        "io.modelcontextprotocol/skills": {}
      }
    })
    expect(surface).toMatchObject({
      elicitation: { form: false, url: true },
      mcpApps: { supported: true, displayModes: ["inline", "fullscreen"], appTools: true },
      tasks: true,
      skills: true,
      events: false
    })
  })
  it("counts an extension sent as null, undefined or false as left out", () => {
    const surface = surfaceOf({
      extensions: {
        "io.modelcontextprotocol/ui": false,
        "io.modelcontextprotocol/tasks": null,
        "io.modelcontextprotocol/skills": undefined,
        "io.modelcontextprotocol/files": {}
      }
    })
    expect(surface).toMatchObject({ mcpApps: { supported: false }, tasks: false, skills: false, files: true })
  })
  it("keeps apps on for a client that describes them oddly", () => {
    expect(surfaceOf({ extensions: { "io.modelcontextprotocol/ui": { displayModes: "inline" } } }).mcpApps).toEqual({
      supported: true,
      displayModes: [],
      appTools: false
    })
  })
})

describe("the surface probe", () => {
  it.effect("is logged once per listing, and never on a call", () =>
    Effect.gen(function* () {
      const probes: Array<unknown> = []
      const logger = Logger.make(({ fiber, message }) => {
        if (String(message) === "mcp.surface.probe") probes.push(fiber.getRef(References.CurrentLogAnnotations))
      })
      yield* Effect.gen(function* () {
        const { call, client } = yield* connect({ caller: everything, capabilities: bothModes })
        yield* call("whoami")
        expect(probes).toEqual([])
        yield* client.listTools()
      }).pipe(Effect.provide(Logger.layer([logger])))
      expect(probes).toEqual([
        expect.objectContaining({
          "mcp.client.name": "test-client",
          "mcp.client.version": "1.2.3",
          "mcp.surface.elicitation.url": true
        })
      ])
    }).pipe(Effect.scoped)
  )
})
