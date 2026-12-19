import * as Ios from "@tutor/design-system/native"
import type { CommandOptions } from "@tutor/design-system/options"
import { Command, Kbd, Row, Span, Stack } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const command = <M>(ctx: RenderContext<M>): CommandOptions<M> => ({
  label: "Add the tutor to Claude Code",
  command: "claude mcp add --transport http tutor https://tutor.example.com/mcp",
  copied: ctx.state === "copied",
  onCopy: ctx.onSync({ state: ctx.state === "copied" ? "idle" : "copied" })
})

const keys: ReadonlyArray<{ readonly keys: ReadonlyArray<string>; readonly does: string }> = [
  { keys: ["Space"], does: "Replay the step" },
  { keys: ["←", "→"], does: "Move between steps" },
  { keys: ["⌘", "K"], does: "Go anywhere" }
]

export const commandExhibit = defineExhibit({
  id: "command",
  title: "Command and Kbd",
  group: "Primitives",
  kind: "primitive",
  summary: "A command to run somewhere else, with Copy, and the names of keys. Both are code, so both are set in mono.",
  code: ['Command(h, { label: "Add the tutor", command, copied, onCopy })', 'Kbd(h, "Space")'],
  variants: [],
  states: [
    { id: "idle", label: "Ready", description: "A long command scrolls sideways and never wraps." },
    { id: "copied", label: "Copied", description: "The button says so for two seconds." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) =>
    Stack(h, { gap: 6 }).children(
      Command(h, command(ctx)),
      Stack(h, { gap: 3 }).children(
        keys.map((hint) =>
          Row(h, { gap: 2 })
            .key(hint.does)
            .children(
              hint.keys.map((key) => Kbd(h, key).key(key)),
              Span(h, { role: "small", tone: "quiet" }).children(hint.does)
            )
        )
      )
    ),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 6 }).children(
      Ios.Command(h, command(ctx)),
      Ios.Stack(h, { gap: 3 }).children(
        keys.map((hint) =>
          Ios.Row(h, { gap: 2 })
            .key(hint.does)
            .children(
              hint.keys.map((key) => Ios.Kbd(h, key).key(key)),
              Ios.Text(h, { role: "small", tone: "quiet" }).children(hint.does)
            )
        )
      )
    )
})
