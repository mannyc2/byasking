import { describe, expect, it } from "@effect/vitest"
import { barHeights, layoutGraph } from "../src/options/index.ts"

const edge = (pair: string) => {
  const [from = "", to = ""] = pair.split(">")
  return { from, to, words: pair }
}
const layout = (nodes: string, ...edges: ReadonlyArray<string>) =>
  layoutGraph({ nodes: nodes.split(""), edges: edges.map(edge) })
const rows = (graph: ReturnType<typeof layoutGraph>) =>
  graph.map(({ cells }) => cells.map(({ node }) => node ?? "|").join(""))

describe("the graph's layout", () => {
  it("puts each thing just above the first one it leads to, and what nothing follows last", () => {
    expect(rows(layout("abc", "a>c", "b>c"))).toEqual(["ab", "c"])
    // b leads only to d, so it sits beside c and not at the top.
    expect(rows(layout("abcd", "a>c", "c>d", "b>d"))).toEqual(["a", "bc", "d"])
  })

  it("gives an edge that skips a row a narrow way through it", () => {
    const graph = layout("abc", "a>b", "b>c", "a>c")
    expect(rows(graph)).toEqual(["a", "b|", "c"])
    const [node, through] = graph[1]?.cells ?? []
    expect(through?.width).toBeLessThan(node?.width ?? 0)
    expect(graph[0]?.below.map(({ arrives }) => arrives)).toEqual([true, false])
    expect(graph[1]?.below.map(({ arrives }) => arrives)).toEqual([true, true])
  })

  it("orders a row by what leads to it, so lines don't cross", () => {
    const graph = layout("abxy", "a>y", "b>x")
    expect(rows(graph)).toEqual(["ab", "yx"])
    for (const { from, to } of graph[0]?.below ?? []) expect(from).toBeCloseTo(to)
  })

  it("leaves out an edge that closes a loop, and one that leads nowhere", () => {
    const graph = layout("ab", "a>b", "b>a", "b>z")
    expect(rows(graph)).toEqual(["a", "b"])
    expect(graph.flatMap(({ below }) => below.map(({ edge }) => edge.words))).toEqual(["a>b"])
  })
})

describe("a chart's bars", () => {
  it("are measured against the tallest, and flat when there's nothing", () => {
    expect(barHeights([{ value: 2 }, { value: 8 }, { value: 0 }])).toEqual([0.25, 1, 0])
    expect(barHeights([{ value: 0 }, { value: 0 }])).toEqual([0, 0])
  })
})
