import * as Ios from "@tutor/design-system/native"
import type { NodeOptions } from "@tutor/design-system/options"
import { Node, Stack, Text } from "@tutor/design-system/web"
import type { ItemMenuOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { ItemMenu } from "@tutor/ui/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"

interface Thing {
  readonly name: string
  readonly node: NodeOptions<never>
}

const things: Record<ItemMenuOptions<unknown>["made"], Thing> = {
  tutor: {
    name: "the first premise",
    node: { label: "You either know what you seek or you do not.", signal: { link: "link1" } }
  },
  learner: {
    name: "your example",
    node: { label: "Half knowing: the word on the tip of your tongue.", signal: { state: "own" } }
  },
  source: {
    name: "Meno 80d",
    node: { label: "And how will you inquire into a thing when you are wholly ignorant of it?" }
  }
}

const madeOf = (ctx: Ctx) => ctx.option("made", ["tutor", "learner", "source"])

const menu = (ctx: Ctx): ItemMenuOptions<Sync> => ({
  key: ctx.key("item"),
  name: things[madeOf(ctx)].name,
  made: madeOf(ctx),
  open: ctx.state === "open",
  onToggle: (open) => ctx.to(open ? "open" : "closed"),
  onPick: () => ctx.to("closed")
})

export const itemMenuExhibit = defineExhibit({
  id: "item-menu",
  title: "ItemMenu",
  group: "Session",
  summary: "What can be done to one thing on the stage, which depends on who put it there.",
  code: ['ItemMenu(h, { key, name: "your example", made: "learner", open, onToggle, onPick }, Node(h, { label }))'],
  variants: [axis("made", "Put there by", { tutor: "The tutor", learner: "The learner", source: "The source" })],
  states: {
    closed: ["Closed", "With a mouse the button shows on hover. On a phone it's always there."],
    open: ["Open", "Arrow keys move, and Escape closes it."]
  },
  defaultViewport: "tablet",
  coversPage: true,
  variantState: "open",
  renderWeb: (h, ctx) =>
    Stack(h, { gap: 3 }).children(
      ItemMenu(h, menu(ctx), Node(h, things[madeOf(ctx)].node)),
      Text(h, { role: "small", tone: "muted" }).children("Rest on it, or press Tab, to see its button.")
    ),
  renderNative: (h, ctx) => IosUi.ItemMenu(h, menu(ctx), Ios.Node(h, things[madeOf(ctx)].node))
})
