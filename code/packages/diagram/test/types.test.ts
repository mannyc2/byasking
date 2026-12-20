import * as Layers from "@effect-diagram/board/Layers"
import * as Diagram from "@effect-diagram/core/Diagram"
import * as Svg from "@effect-diagram/render/Svg"
import * as Look from "@effect-diagram/scene/Look"
import * as Types from "@effect-diagram/types/Types"
import { Flowchart } from "@effect-diagram/types/types/flowchart"
import { Effect, Schema } from "effect"
import { describe, expect, it } from "vitest"
import { DIAGRAM_TYPES, DiagramBody, DiagramSource } from "../src/types.ts"

describe("@tutor/diagram/types", () => {
  it("lists all 33 effect-diagram v3 types matching @effect-diagram/types", () => {
    expect(DIAGRAM_TYPES).toHaveLength(33)
    expect([...DIAGRAM_TYPES]).toEqual([...Types.folders])
  })

  it("round-trips DiagramSource and DiagramBody schemas", () => {
    const source = Schema.decodeSync(DiagramSource)({
      _tag: "Mermaid",
      text: "flowchart LR\n  a[Opinion] --> b[Knowledge]"
    })
    expect(source._tag).toBe("Mermaid")

    const body = Schema.decodeSync(DiagramBody)({
      version: 3,
      type: "flowchart",
      title: "Opinion to knowledge",
      model: { nodes: [], edges: [] },
      outline: [{ text: "Opinion leads to knowledge", depth: 0 }]
    })
    expect(body.version).toBe(3)
    expect(body.type).toBe("flowchart")
  })

  it("draws a Flowchart through effect-diagram 3.0.0's unified Effect pipeline", async () => {
    const { problems, scene } = await Effect.runPromise(
      Diagram.draw(
        Flowchart,
        {
          nodes: [
            { id: "opinion", label: "True opinion" },
            { id: "knowledge", label: "Knowledge" }
          ],
          edges: [{ from: "opinion", to: "knowledge", label: "account" }]
        },
        { look: Look.standard }
      ).pipe(Effect.provide(Layers.test))
    )
    expect(problems).toEqual([])
    const svg = Svg.write(scene)
    expect(svg).toContain("<svg")
    expect(svg).toContain("True opinion")
    expect(svg).toContain("Knowledge")
  })
})
