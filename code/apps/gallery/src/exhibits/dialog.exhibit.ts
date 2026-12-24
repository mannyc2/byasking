import * as Ios from "@tutor/design-system/native"
import { Dialog } from "@tutor/design-system/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

export const dialogExhibit = defineExhibit({
  id: "dialog",
  title: "Dialog",
  group: "Overlays",
  summary: "Asks before a loss that can't be undone. It names what goes, and Cancel has focus.",
  code: ['Dialog(h, { key, open, title: "Delete Meno, Part 1?", onClose }, content, [cancel, confirm])'],
  states: {
    closed: ["Closed", "The button that asks is never red. The one that does it is."],
    open: ["Open", "Escape, a press outside and Cancel all mean no."]
  },
  defaultViewport: "phone",
  coversPage: true,
  ...composed(({ draw, Pressable, Stack, Text }, ctx) => {
    const close = ctx.to("closed")
    return Stack({ align: "start" }).children(
      Pressable({ label: "Delete this course", onPress: ctx.to("open") }),
      draw(
        Dialog<Sync>,
        Ios.Dialog,
        { key: ctx.key("delete"), open: ctx.state === "open", title: "Delete Meno, Part 1?", onClose: close },
        Stack({ gap: 2 }).children(
          Text().children("Your levels, the notes you left and 14 sessions go with it."),
          Text({ role: "small", tone: "quiet" }).children(
            "This can't be undone. Download a copy first if you want to keep them."
          )
        ),
        [
          Pressable({ label: "Cancel", onPress: close }).key("cancel"),
          Pressable({ label: "Delete the course", emphasis: "danger", onPress: close }).key("confirm")
        ]
      )
    )
  })
})
