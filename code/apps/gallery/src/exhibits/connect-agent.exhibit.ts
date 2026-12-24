import * as IosUi from "@tutor/ui/native"
import { ConnectAgent } from "@tutor/ui/web"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { drawnBehind } from "../core/draw.ts"

export const connectAgentExhibit = defineExhibit({
  id: "connect-agent",
  title: "ConnectAgent",
  group: "Components",
  summary: "How to let an agent in, for someone who pressed something that needs one. It notices when one has come.",
  code: ["ConnectAgent(h, { key, open, way, address, copied, agent, next, onPick, onCopy, onClose })"],
  variants: [axis("way", "Agent", { claude_code: "Claude Code", claude_ai: "Claude", other: "Another" })],
  states: {
    waiting: ["Waiting", "One thing to copy, where it goes, and that the page is watching."],
    copied: ["Copied", "The button says so for two seconds."],
    connected: ["Connected", "Says which agent came, and what to do next."],
    closed: ["Closed", "What was pressed to get here."]
  },
  mcp: false,
  defaultViewport: "phone",
  coversPage: true,
  ...drawnBehind(
    (ctx) => ({ label: "Connect an agent", emphasis: "primary", onPress: ctx.to("waiting") }),
    ConnectAgent<Sync>,
    IosUi.ConnectAgent,
    (ctx) => {
      const way = ctx.option("way", ["claude_code", "claude_ai", "other"])
      const close = ctx.to("closed")
      return {
        key: ctx.key("connect"),
        open: ctx.state !== "closed",
        way,
        address: "https://tutor.example.com/mcp",
        copied: ctx.state === "copied",
        agent: ctx.state === "connected" ? way : undefined,
        next: {
          words: "Open the session, then ask your agent to begin. The page follows along.",
          action: { label: "Open the session", emphasis: "primary" as const, onPress: close }
        },
        onPick: (picked) => ctx.onSync({ variants: { way: picked }, state: "waiting" }),
        onCopy: ctx.to("copied"),
        onClose: close
      }
    }
  )
})
