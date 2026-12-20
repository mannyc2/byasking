import { describe, expect, it } from "@effect/vitest"
import {
  apiContracts,
  corpusHttpContracts,
  corpusToolContracts,
  diagramHttpContracts,
  diagramToolContracts,
  stageHttpContracts,
  stageToolContracts,
  toolContracts,
  toolScopes
} from "../src/index.ts"

const toolNames = toolContracts.map((c): string => c.contractName)
const endpoints = Object.values(apiContracts).flatMap((group) => [...group])
const endpointNames = endpoints.map((c): string => c.contractName)

/** A route's shape, with every parameter the same: `/a/:x` and `/a/:y` are one route to a router. */
const shapeOf = (method: string, path: string) => `${method} ${path.replace(/:[A-Za-z]+/g, ":")}`

/**
 * What apps/api's own routers answer, beside the contracts: the stage's extra routes, the board's REST routes, the
 * catalogue, settings and keys, device codes, the agent, the live socket and the pages. No contract may take one.
 */
const routerRoutes = [
  "GET /api/sessions/:courseId/stage",
  "POST /api/sessions/:courseId/answers/*",
  "POST /api/sessions/:courseId/steer",
  "DELETE /api/sessions/:courseId/own-nodes/:nodeId",
  "PATCH /api/sessions/:sessionId/beats/:beatId",
  "GET /api/diagrams/guide",
  "POST /api/diagrams/check",
  "GET /api/courses/:courseId/diagrams",
  "POST /api/courses/:courseId/diagrams",
  "GET /api/diagrams/:diagramId",
  "PATCH /api/diagrams/:diagramId",
  "POST /api/diagrams/:diagramId/actions",
  "GET /api/catalogue",
  "GET /api/catalogue/:courseId",
  "POST /api/catalogue/:courseId/copy",
  "GET /api/catalogue/:courseId/counts",
  "POST /api/catalogue/:courseId/publish",
  "POST /api/catalogue/:courseId/report",
  "GET /api/courses/:courseId/corpus/search",
  "POST /api/courses/:courseId/sources",
  "GET /api/courses/:courseId/sources/:sourceId/passage",
  "GET /api/settings",
  "PATCH /api/settings",
  "GET /api/tokens",
  "POST /api/tokens",
  "DELETE /api/tokens/:tokenId",
  "GET /api/keys/anthropic",
  "PUT /api/keys/anthropic",
  "DELETE /api/keys/anthropic",
  "GET /api/account/status",
  "POST /api/account/delete",
  "POST /api/account/delete/undo",
  "GET /api/unsubscribe",
  "POST /api/unsubscribe",
  "POST /api/agent/turn",
  "GET /api/agents",
  "GET /api/me",
  "GET /api/live"
]

describe("the capability registry", () => {
  it("names every tool once, and knows each one's scope", () => {
    expect(new Set(toolNames).size).toBe(toolNames.length)
    expect([...toolScopes.keys()]).toEqual(toolNames)
  })

  it("serves every contract Wave 3 and the board declared, on the surfaces they declared", () => {
    for (const contract of [...stageToolContracts, ...corpusToolContracts, ...diagramToolContracts]) {
      expect(toolNames).toContain(contract.contractName)
    }
    const http = [...Object.values(stageHttpContracts), ...Object.values(diagramHttpContracts)].flat()
    for (const contract of http) expect(endpointNames).toContain(contract.contractName)
    // The catalogue's addresses carry the course in the path, so CourseRoutes answers them and no contract has one.
    for (const contract of corpusHttpContracts) expect(endpointNames).not.toContain(contract.contractName)
    expect(toolNames).toEqual(expect.arrayContaining(["get_settings", "edit_skill_map"]))
    expect(endpointNames).toContain("correct_grade")
  })

  it("gives every endpoint its own address", () => {
    expect(endpoints.every(({ spec }) => spec.http !== undefined)).toBe(true)
    const shapes = endpoints.flatMap(({ spec }) => (spec.http ? [shapeOf(spec.http.method, spec.http.path)] : []))
    expect(new Set(shapes).size).toBe(shapes.length)
  })

  it("takes no address one of the API's own routers answers", () => {
    const taken = new Set(
      routerRoutes.map((route) => {
        const [method = "", path = ""] = route.split(" ")
        return shapeOf(method, path)
      })
    )
    const clashes = endpoints.flatMap(({ contractName, spec }) =>
      spec.http && taken.has(shapeOf(spec.http.method, spec.http.path)) ? [contractName] : []
    )
    expect(clashes).toEqual([])
  })
})
