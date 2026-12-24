import * as Ios from "@tutor/design-system/native"
import { Facts, Sheet } from "@tutor/design-system/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"

const passage =
  "And how will you inquire into a thing when you are wholly ignorant of what it is? Even if you happen to bump right into it, how will you know it is the thing you didn't know?"

export const sheetExhibit = defineExhibit({
  id: "sheet",
  title: "Sheet",
  group: "Overlays",
  summary:
    "More about what's on the page. It comes up from the foot of a phone, and sits beside the page on a desktop.",
  code: ['Sheet(h, { key, open, title: "Where this comes from", beside, sizes, onClose }, content)'],
  states: {
    closed: ["Closed", "The page as it was."],
    medium: ["Open", "Half the screen on a phone. Beside the page, the page stays in use."],
    large: ["Dragged up", "Drag or press the grip. On iOS it's full height for now."]
  },
  mcp: false,
  defaultViewport: "phone",
  coversPage: true,
  ...composed(({ draw, Pressable, Stack, Text }, ctx) =>
    Stack({ align: "start" }).children(
      Pressable({ label: "Show the source", onPress: ctx.to("medium") }),
      draw(
        Sheet<Sync>,
        Ios.Sheet,
        {
          key: ctx.key("source"),
          open: ctx.state !== "closed",
          title: "Where this comes from",
          beside: ctx.surface === "web-desktop",
          sizes: { size: ctx.stateIn(["large"]) ?? "medium", onResize: ctx.to },
          onClose: ctx.to("closed")
        },
        Stack({ gap: 5 }).children(
          draw(Facts<Sync>, Ios.Facts, { layout: "rows" }, [
            { label: "Work", value: "Plato, Meno" },
            { label: "Translator", value: "G. M. A. Grube" },
            { label: "Passage", value: "80d" }
          ]),
          Text({ role: "reading" }).children(passage)
        )
      )
    )
  )
})
