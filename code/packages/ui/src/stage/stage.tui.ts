import type { OpenTui } from "@effect/ui-opentui"
import { Graph, Node, Scene, SceneBody, Scroll } from "@tutor/design-system/tui"
import { opacity } from "@tutor/design-system/tokens"
import { ItemMenu } from "../item-menu/item-menu.tui.ts"
import type { StageGraph } from "./parts.logic.ts"
import { type StageOptions, type StagePart, stageWords } from "./stage.logic.ts"

export interface TerminalStageOptions extends StageOptions {
  /** Takes the height that's left and scrolls the scene inside it, so the foot stays in view. */
  readonly fill?: boolean
}

/** `foot` is what belongs to the picture: the captions, and the dots of its steps. */
export const Stage = <M, R = never>(
  h: OpenTui.Tags<M>,
  o: TerminalStageOptions,
  scene: OpenTui.NoTextInput<M, R>,
  foot?: OpenTui.NoTextInput<M, R>
) => {
  const { label } = stageWords(o)
  const body = SceneBody(h)
    .style({ opacity: o.state === "held" ? opacity.dimmed : 1 })
    .children(scene)
  return Scene(h, { ...o, label })
    .style(o.fill === true ? { flexGrow: 1, flexShrink: 1 } : {})
    .children(
      o.fill === true ? Scroll(h, { label }).children(body) : body,
      foot !== undefined && h.box.style({ flexDirection: "column", flexShrink: 0 }).children(foot)
    )
}

/** A part of a scene as a node, with its menu when it has one. */
export const PartNode = <M>(h: OpenTui.Tags<M>, { id, menu, node }: StagePart<M>) =>
  menu === undefined ? Node(h, node).key(id) : ItemMenu(h, menu, Node(h, node))

/** Parts and what they lead to. */
export const PartsGraph = <M>(
  h: OpenTui.Tags<M>,
  { columns, graph, key, parts }: StageGraph<M> & { readonly columns?: number }
) =>
  h.box.key(`${key}:graph`).children(
    Graph(h, { ...graph, ...(columns === undefined ? {} : { columns }) }, (id) => {
      const part = parts.get(id)
      return part === undefined ? [] : PartNode(h, part)
    })
  )
