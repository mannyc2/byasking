import * as Ios from "@tutor/design-system/native"
import type { NodeOptions } from "@tutor/design-system/options"
import { Node, Row, SceneBody } from "@tutor/design-system/web"
import type { SavedBeat, SavedBeatsOptions } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { SavedBeats } from "@tutor/ui/corpus/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"
import { inTime, now } from "./samples.ts"

type Scene = ReadonlyArray<NodeOptions<never>>

const paradox: Scene = [
  { label: "You know it", signal: { link: "link1" } },
  { label: "You don't know it", signal: { link: "link2" } }
]
const counting: Scene = [{ label: "Four feet" }, { label: "Eight feet", signal: { state: "attention" } }]
const recollection: Scene = [{ label: "Only asked questions" }, { label: "Finds the answer" }]

const beats = <M, Content>(ctx: RenderContext<M>, draw: (scene: Scene) => Content): SavedBeatsOptions<M, Content> => {
  const stay = ctx.onSync({ state: "saved" })
  const beat = (key: string, title: string, skill: string, days: number, scene: Scene): SavedBeat<M, Content> => ({
    key,
    title,
    skill,
    savedAt: inTime({ days }),
    pinned: ctx.state === "pinned" && key === "counting",
    preview: draw(scene),
    href: `#beat-${key}`,
    onPin: ctx.onSync({ state: ctx.state === "pinned" ? "saved" : "pinned" }),
    menu: {
      open: ctx.state === "menu" && key === "paradox",
      onToggle: (open) => ctx.onSync({ state: open ? "menu" : "saved" }),
      onPick: () => stay
    }
  })
  return {
    key: `beats:${ctx.instance}`,
    layout: variantValue(ctx.variants, "layout", "grid") === "list" ? "list" : "grid",
    now,
    loading: ctx.state === "loading",
    beats:
      ctx.state === "empty"
        ? []
        : [
            beat("paradox", "Either way, there seems to be nothing to look for", "Meno's paradox", -1, paradox),
            beat("counting", "The boy doubles the side. What happens to the square?", "Doubling", -4, counting),
            beat("recollection", "Nobody told him, and still he finds it", "Recollection", -9, recollection)
          ]
  }
}

export const savedBeatsExhibit = defineExhibit({
  id: "saved-beats",
  title: "SavedBeats",
  group: "Components",
  kind: "component",
  summary: "Beats the learner kept from the stage, each with its scene drawn small.",
  code: ["SavedBeats(h, { key, layout, now, loading, beats })"],
  variants: [
    {
      key: "layout",
      label: "Layout",
      defaultValue: "grid",
      options: [
        { value: "grid", label: "Grid" },
        { value: "list", label: "List" }
      ]
    }
  ],
  states: [
    { id: "saved", label: "Saved", description: "The newest first." },
    { id: "pinned", label: "One pinned", description: "Pinned ones come before the rest." },
    { id: "menu", label: "Menu open", description: "Edit changes the title, and Remove can be undone." },
    { id: "loading", label: "Loading", description: "Holds the space of three beats." },
    { id: "empty", label: "None yet", description: "Says where they come from." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  coversPage: true,
  renderWeb: (h, ctx) =>
    SavedBeats(
      h,
      beats(ctx, (scene) =>
        SceneBody(h).children(
          Row(h, { gap: 3, align: "stretch", justify: "center" }).children(
            scene.map((node) => Node(h, node).key(node.label))
          )
        )
      )
    ),
  renderNative: (h, ctx) =>
    IosCorpus.SavedBeats(
      h,
      beats(ctx, (scene) =>
        Ios.SceneBody(h).children(
          Ios.Stack(h, { gap: 3 }).children(scene.map((node) => Ios.Node(h, node).key(node.label)))
        )
      )
    )
})
