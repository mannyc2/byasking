import * as Ios from "@tutor/design-system/native"
import { Node, Pressable, Stack } from "@tutor/design-system/web"
import type { WhyContent, WhyPanelOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { WhyPanel } from "@tutor/ui/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"
import { inTime, now } from "./samples.ts"

const node = { label: "You either know what you seek or you do not.", signal: { state: "conflict" as const } }

const contentOf = <M>(ctx: RenderContext<M>): WhyContent<M> => {
  if (ctx.state === "loading") return { _tag: "Loading" }
  if (ctx.state === "failed") return { _tag: "Failed", onRetry: ctx.onSync({ state: "ready" }) }
  return {
    _tag: "Ready",
    claim: "Your example is something a person half knows, and the first premise leaves no room for that.",
    evidence: [
      { quote: "I know the word, I just can't say it yet.", from: "Your answer, a few minutes ago" },
      { quote: "He who does not know may still have true notions of that which he does not know.", from: "Meno 85c" }
    ],
    made: { by: "claude_code", at: inTime({ minutes: -4 }), now }
  }
}

const panel = <M>(ctx: RenderContext<M>): WhyPanelOptions<M> => ({
  key: `why:${ctx.instance}`,
  open: ctx.state !== "closed",
  onClose: ctx.onSync({ state: "closed" }),
  content: contentOf(ctx)
})

const opener = <M>(ctx: RenderContext<M>) => ({
  label: "Why the tutor thinks this",
  size: "small" as const,
  onPress: ctx.onSync({ state: "ready" })
})

export const whyPanelExhibit = defineExhibit({
  id: "why-panel",
  title: "WhyPanel",
  group: "Components",
  kind: "component",
  summary: "What the tutor thinks and what it had to go on. It opens from a thing's menu, beside the stage.",
  code: ['WhyPanel(h, { key, open, onClose, content: { _tag: "Ready", claim, evidence, made } })'],
  variants: [],
  states: [
    { id: "ready", label: "Ready", description: "One sentence, then the words it rests on, then who made it." },
    { id: "loading", label: "Loading", description: "The panel opens at once." },
    { id: "failed", label: "Failed", description: "Try again, without closing it." },
    { id: "closed", label: "Closed", description: "In a session, the thing's own menu opens it." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "desktop",
  coversPage: true,
  renderWeb: (h, ctx) =>
    Stack(h, { gap: 3, align: "start" }).children(Node(h, node), Pressable(h, opener(ctx)), WhyPanel(h, panel(ctx))),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 3 }).children(Ios.Node(h, node), Ios.Pressable(h, opener(ctx)), IosUi.WhyPanel(h, panel(ctx)))
})
