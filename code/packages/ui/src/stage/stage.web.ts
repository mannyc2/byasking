import { Graph, Node, Scene, SceneBody } from "@tutor/design-system/web"
import { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { ItemMenu } from "../item-menu/item-menu.web.ts"
import type { StageGraph } from "./parts.logic.ts"
import { type StageOptions, type StagePart, stageWords } from "./stage.logic.ts"

/** `foot` is what belongs to the picture: the captions, and the dots of its steps. */
export const Stage = <M>(
  h: Html.H<M>,
  o: StageOptions,
  scene: View.Content<M, never>,
  foot?: View.Content<M, never>
) => {
  const { hint, label } = stageWords(o)
  return Scene(h, { ...o, label })
    .class("c-stage")
    .attrs({ "data-stage": o.state, "aria-description": hint })
    .children(
      SceneBody(h)
        // Nothing in a picture that's only to look at takes a press or the keyboard.
        .attr("inert", o.state === "held" ? "" : undefined)
        .children(scene),
      foot !== undefined && h.div.children(foot)
    )
}

/** A part of a scene as a node, with its menu when it has one. */
export const PartNode = <M>(h: Html.H<M>, { id, menu, node }: StagePart<M>) =>
  menu === undefined ? Node(h, node).key(id) : ItemMenu(h, menu, Node(h, node)).class("c-part")

/** Parts and what they lead to. */
export const PartsGraph = <M>(h: Html.H<M>, { graph, parts }: StageGraph<M>) =>
  Graph(h, graph, (id) => {
    const part = parts.get(id)
    return part === undefined ? View.text("") : PartNode(h, part)
  })
