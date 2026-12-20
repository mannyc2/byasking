import type { Native } from "@effect/ui-native"
import { Graph, Node, Scene, SceneBody } from "@tutor/design-system/native"
import { opacity, space } from "@tutor/design-system/tokens"
import { ItemMenu } from "../item-menu/item-menu.native.ts"
import { keyed } from "./keyed.native.ts"
import type { StageGraph } from "./parts.logic.ts"
import { type StageOptions, type StagePart, stageWords } from "./stage.logic.ts"

/** `foot` is what belongs to the picture: the captions, and the dots of its steps. */
export const Stage = <M, R = never>(
  h: Native.Tags<M>,
  o: StageOptions,
  scene: Native.NoTextInput<M, R>,
  foot?: Native.NoTextInput<M, R>
) => {
  const { hint, label } = stageWords(o)
  return Scene(h, { ...o, label })
    .prop("accessibilityHint", hint)
    .children(
      SceneBody(h)
        .style({ opacity: o.state === "held" ? opacity.dimmed : 1 })
        .children(scene),
      foot !== undefined && h.view.style({ gap: space[4] }).children(foot)
    )
}

/** A part of a scene as a node, with its menu when it has one. */
export const PartNode = <M>(h: Native.Tags<M>, { id, menu, node }: StagePart<M>) =>
  menu === undefined ? Node(h, node).key(id) : ItemMenu(h, menu, Node(h, node))

/** Parts and what they lead to. */
export const PartsGraph = <M>(h: Native.Tags<M>, { graph, key, parts }: StageGraph<M>) =>
  keyed(
    `${key}:graph`,
    Graph(h, graph, (id) => {
      const part = parts.get(id)
      return part === undefined ? [] : PartNode(h, part)
    })
  )
