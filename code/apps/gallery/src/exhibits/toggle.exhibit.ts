import * as Ios from "@tutor/design-system/native"
import { Checkbox, Divider, Switch } from "@tutor/design-system/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

export const toggleExhibit = defineExhibit({
  id: "switch",
  title: "Switch and Checkbox",
  group: "Fields",
  summary:
    "A switch takes effect at once. A checkbox is saved with the rest of its form. The whole row presses either.",
  code: ['Switch(h, { label: "Remind me when reviews are due", checked, onToggle })'],
  states: {
    on: ["On", "Ink, never green."],
    off: ["Off", "The label says what on means, so it reads right either way."],
    disabled: ["Disabled", "Drawn at 45 percent."]
  },
  defaultViewport: "phone",
  ...composed(({ draw, Stack }, ctx) => {
    const shared = {
      checked: ctx.state === "on",
      disabled: ctx.state === "disabled",
      onToggle: (checked: boolean) => ctx.to(checked ? "on" : "off")
    }
    return Stack({ gap: 2 }).children(
      draw(Switch<Sync>, Ios.Switch, {
        label: "Remind me when reviews are due",
        detail: "One message at 8:00 on days you have any.",
        ...shared
      }),
      draw(Divider<Sync>, Ios.Divider),
      draw(Checkbox<Sync>, Ios.Checkbox, {
        key: ctx.key("rights"),
        label: "I have the right to share this text",
        ...shared
      })
    )
  })
})
