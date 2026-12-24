import * as Ios from "@tutor/design-system/native"
import type { GraphOptions, Signal } from "@tutor/design-system/options"
import { Graph, Node, Scene, SceneBody } from "@tutor/design-system/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

const words: Record<string, string> = {
  know: "You know it, or you don't",
  seek: "Nobody seeks what they know",
  lost: "Nobody finds what they can't recognise",
  half: "You can half know a thing",
  vain: "So inquiry is in vain"
}

const named: Signal = { link: "link1" }
const own: Signal = { state: "own" }

const argument = (state: string): GraphOptions => ({
  label: "Meno's paradox",
  nodes: ["know", "seek", "lost", "half", "vain"],
  edges: [
    { from: "know", to: "seek", words: "The first premise supports the second" },
    { from: "know", to: "lost", words: "The first premise supports the third" },
    { from: "seek", to: "vain", words: "The second premise leads to the conclusion" },
    {
      from: "lost",
      to: "vain",
      words: "The third premise leads to the conclusion",
      signal: state === "named" ? named : undefined
    },
    ...(state === "against"
      ? [
          {
            from: "half",
            to: "know",
            against: true,
            signal: own,
            words: "Half knowing argues against the first premise"
          }
        ]
      : [])
  ]
})

const nodeOptions = (id: string, state: string) => ({
  label: words[id] ?? id,
  signal: id === "half" ? own : state === "named" && id === "lost" ? named : undefined
})

/** The learner's own idea joins once they've said it. */
const shown = (state: string): GraphOptions => {
  const graph = argument(state)
  return state === "against" ? graph : { ...graph, nodes: graph.nodes.filter((id) => id !== "half") }
}

export const graphExhibit = defineExhibit({
  id: "graph",
  title: "Graph",
  group: "Primitives",
  summary: "Things and what they lead to, top to bottom. It places the nodes; you say what each one looks like.",
  code: ["Graph(h, { label, nodes, edges: [{ from, to, words }] }, (id) => Node(h, { label: wordsFor(id) }))"],
  states: {
    plain: ["As stated", "One arrowhead, however many lines arrive."],
    named: ["The caption names one", "That line and its premise take the caption's hue."],
    against: ["An objection", "A strike across the line, and the learner's idea in dashes."]
  },
  defaultViewport: "phone",
  ...composed(({ draw }, { state }) =>
    draw(Scene<Sync>, Ios.Scene, { label: "Meno's paradox", size: "compact" }).children(
      draw(SceneBody<Sync>, Ios.SceneBody).children(
        draw(Graph<Sync>, Ios.Graph, shown(state), (id) => draw(Node<Sync>, Ios.Node, nodeOptions(id, state)))
      )
    )
  )
})
