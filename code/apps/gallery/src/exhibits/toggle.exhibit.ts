import * as Ios from "@tutor/design-system/native"
import type { CheckboxOptions, SwitchOptions } from "@tutor/design-system/options"
import { Checkbox, Divider, Stack, Switch } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const toggle = <M>(ctx: RenderContext<M>): SwitchOptions<M> => ({
  label: "Remind me when reviews are due",
  detail: "One message at 8:00 on days you have any.",
  checked: ctx.state === "on",
  disabled: ctx.state === "disabled",
  onToggle: (checked) => ctx.onSync({ state: checked ? "on" : "off" })
})

const agree = <M>(ctx: RenderContext<M>): CheckboxOptions<M> => ({
  key: `rights:${ctx.instance}`,
  label: "I have the right to share this text",
  checked: ctx.state === "on",
  disabled: ctx.state === "disabled",
  onToggle: (checked) => ctx.onSync({ state: checked ? "on" : "off" })
})

export const toggleExhibit = defineExhibit({
  id: "switch",
  title: "Switch and Checkbox",
  group: "Fields",
  kind: "primitive",
  summary:
    "A switch takes effect at once. A checkbox is saved with the rest of its form. The whole row presses either.",
  code: ['Switch(h, { label: "Remind me when reviews are due", checked, onToggle })'],
  variants: [],
  states: [
    { id: "on", label: "On", description: "Ink, never green." },
    { id: "off", label: "Off", description: "The label says what on means, so it reads right either way." },
    { id: "disabled", label: "Disabled", description: "Drawn at 45 percent." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => Stack(h, { gap: 2 }).children(Switch(h, toggle(ctx)), Divider(h), Checkbox(h, agree(ctx))),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 2 }).children(Ios.Switch(h, toggle(ctx)), Ios.Divider(h), Ios.Checkbox(h, agree(ctx)))
})
