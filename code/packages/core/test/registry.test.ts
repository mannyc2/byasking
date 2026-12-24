import { describe, expect, it } from "@effect/vitest"
import {
  apiContracts,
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

/** What apps/api's own routers answer under /api, beside the contracts. No contract may take one. */
const routerRoutes = [
  "GET /api/live",
  "GET /api/account/export.json",
  "GET /api/unsubscribe",
  "POST /api/unsubscribe",
  "POST /api/billing/webhook",
  "POST /api/courses/:courseId/sources/upload"
]

describe("the capability registry", () => {
  it("names every tool once, and knows each one's scope", () => {
    expect(new Set(toolNames).size).toBe(toolNames.length)
    expect([...toolScopes.keys()]).toEqual(toolNames)
  })

  it("serves the stage's, the corpus's and the board's contracts on the surfaces they declare", () => {
    for (const contract of [...stageToolContracts, ...corpusToolContracts, ...diagramToolContracts]) {
      expect(toolNames).toContain(contract.contractName)
    }
    const http = [...Object.values(stageHttpContracts), ...Object.values(diagramHttpContracts)].flat()
    for (const contract of http) expect(endpointNames).toContain(contract.contractName)
    for (const contract of corpusToolContracts) expect(endpointNames).toContain(contract.contractName)
    expect(toolNames).toEqual(expect.arrayContaining(["get_settings", "edit_skill_map"]))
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
