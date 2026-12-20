import * as Ios from "@tutor/design-system/native"
import { Pressable, Row } from "@tutor/design-system/web"
import type { ConnectAgentOptions, ConnectWay } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { ConnectAgent } from "@tutor/ui/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const wayOf = (value: string): ConnectWay => (value === "claude_ai" || value === "other" ? value : "claude_code")

const connect = <M>(ctx: RenderContext<M>): ConnectAgentOptions<M> => {
  const way = wayOf(variantValue(ctx.variants, "way", "claude_code"))
  const close = ctx.onSync({ state: "closed" })
  return {
    key: `connect:${ctx.instance}`,
    open: ctx.state !== "closed",
    way,
    address: "https://tutor.example.com/mcp",
    copied: ctx.state === "copied",
    agent: ctx.state === "connected" ? way : undefined,
    next: {
      words: "Open the session, then ask your agent to begin. The page follows along.",
      action: { label: "Open the session", emphasis: "primary", onPress: close }
    },
    onPick: (picked) => ctx.onSync({ variants: { way: picked }, state: "waiting" }),
    onCopy: ctx.onSync({ state: "copied" }),
    onClose: close
  }
}

const opener = <M>(ctx: RenderContext<M>) => ({
  label: "Start review",
  emphasis: "primary" as const,
  onPress: ctx.onSync({ state: "waiting" })
})

export const connectAgentExhibit = defineExhibit({
  id: "connect-agent",
  title: "ConnectAgent",
  group: "Components",
  kind: "component",
  summary: "How to let an agent in, for someone who pressed something that needs one. It notices when one has come.",
  code: ["ConnectAgent(h, { key, open, way, address, copied, agent, next, onPick, onCopy, onClose })"],
  variants: [
    {
      key: "way",
      label: "Agent",
      defaultValue: "claude_code",
      options: [
        { value: "claude_code", label: "Claude Code" },
        { value: "claude_ai", label: "Claude" },
        { value: "other", label: "Another" }
      ]
    }
  ],
  states: [
    {
      id: "waiting",
      label: "Waiting",
      description: "One thing to copy, where it goes, and that the page is watching."
    },
    { id: "copied", label: "Copied", description: "The button says so for two seconds." },
    { id: "connected", label: "Connected", description: "Says which agent came, and what to do next." },
    { id: "closed", label: "Closed", description: "What was pressed to get here." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "phone",
  coversPage: true,
  renderWeb: (h, ctx) => Row(h).children(Pressable(h, opener(ctx)), ConnectAgent(h, connect(ctx))),
  renderNative: (h, ctx) => Ios.Stack(h).children(Ios.Pressable(h, opener(ctx)), IosUi.ConnectAgent(h, connect(ctx)))
})
