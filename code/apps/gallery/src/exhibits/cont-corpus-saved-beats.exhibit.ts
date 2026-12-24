import * as Ios from "@tutor/design-system/native"
import type { NodeOptions } from "@tutor/design-system/options"
import { Node, Row, SceneBody } from "@tutor/design-system/web"
import type { SavedBeat, SavedBeatsOptions } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { SavedBeats } from "@tutor/ui/corpus/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { inTime, now } from "./samples.ts"

type Scene = ReadonlyArray<NodeOptions<never>>

const paradox: Scene = [
  { label: "You know it", signal: { link: "link1" } },
  { label: "You don't know it", signal: { link: "link2" } }
]
const counting: Scene = [{ label: "Four feet" }, { label: "Eight feet", signal: { state: "attention" } }]
const recollection: Scene = [{ label: "Only asked questions" }, { label: "Finds the answer" }]

const beats = <Content>(ctx: Ctx, draw: (scene: Scene) => Content): SavedBeatsOptions<Sync, Content> => {
  const stay = ctx.to("saved")
  const beat = (key: string, title: string, skill: string, days: number, scene: Scene): SavedBeat<Sync, Content> => ({
    key,
    title,
    skill,
    savedAt: inTime({ days }),
    pinned: ctx.state === "pinned" && key === "counting",
    preview: draw(scene),
    href: `#beat-${key}`,
    onPin: ctx.to(ctx.state === "pinned" ? "saved" : "pinned"),
    menu: {
      open: ctx.state === "menu" && key === "paradox",
      onToggle: (open) => ctx.to(open ? "menu" : "saved"),
      onPick: () => stay
    }
  })
  return {
    key: ctx.key("beats"),
    layout: ctx.option("layout", ["grid", "list"]),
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
  summary: "Beats the learner kept from the stage, each with its scene drawn small.",
  code: ["SavedBeats(h, { key, layout, now, loading, beats })"],
  variants: [axis("layout", "Layout", { grid: "Grid", list: "List" })],
  states: {
    saved: ["Saved", "The newest first."],
    pinned: ["One pinned", "Pinned ones come before the rest."],
    menu: ["Menu open", "Edit changes the title, and Remove can be undone."],
    loading: ["Loading", "Holds the space of three beats."],
    empty: ["None yet", "Says where they come from."]
  },
  mcp: false,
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
