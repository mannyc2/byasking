import * as Ios from "@tutor/design-system/native"
import { Command, Kbd } from "@tutor/design-system/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

const hints = [
  { keys: ["Space"], does: "Replay the step" },
  { keys: ["←", "→"], does: "Move between steps" },
  { keys: ["⌘", "K"], does: "Go anywhere" }
]

export const commandExhibit = defineExhibit({
  id: "command",
  title: "Command and Kbd",
  group: "Primitives",
  summary: "A command to run somewhere else, with Copy, and the names of keys. Both are code, so both are set in mono.",
  code: ['Command(h, { label: "Add the tutor", command, copied, onCopy })', 'Kbd(h, "Space")'],
  states: {
    idle: ["Ready", "A long command scrolls sideways and never wraps."],
    copied: ["Copied", "The button says so for two seconds."]
  },
  defaultViewport: "tablet",
  ...composed(({ draw, Row, Span, Stack }, ctx) =>
    Stack({ gap: 6 }).children(
      draw(Command<Sync>, Ios.Command, {
        label: "Add the tutor to Claude Code",
        command: "claude mcp add --transport http tutor https://tutor.example.com/mcp",
        copied: ctx.state === "copied",
        onCopy: ctx.to(ctx.state === "copied" ? "idle" : "copied")
      }),
      Stack({ gap: 3 }).children(
        hints.map(({ does, keys }) =>
          Row({ gap: 2 })
            .key(does)
            .children(
              ...keys.map((key) => draw(Kbd<Sync>, Ios.Kbd, key).key(key)),
              Span({ role: "small", tone: "quiet" }).children(does)
            )
        )
      )
    )
  )
})
