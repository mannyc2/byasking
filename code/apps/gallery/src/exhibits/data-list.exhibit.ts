import * as IosUi from "@tutor/ui/native"
import { DataList, Due, LevelMeter } from "@tutor/ui/web"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"
import { inTime, now, skills } from "./samples.ts"

export const dataListExhibit = defineExhibit({
  id: "data-list",
  title: "DataList",
  group: "Components",
  summary:
    "Rows between hairlines. A row can be a link and still have a button of its own, and what ends it lines up with the rows above and below.",
  code: [
    'DataList(h, { label: "Skills", more }, [{ key, title, detail, href, ends: [LevelMeter(h, { skill, level })], act }])'
  ],
  variants: [
    axis("density", "Row height", { comfortable: "Two lines", compact: "One line" }),
    axis("act", "What a row can do", { open: "Open", resume: "Open, and a button of its own" })
  ],
  states: {
    ready: ["Ready", "All of them are here."],
    more: ["More", "The rest come when asked for, so the page has an end."],
    "loading-more": ["Loading more", "What's here stays."],
    loading: ["Loading", "Holds the space of three rows, and stays still."]
  },
  defaultViewport: "tablet",
  ...composed(({ draw, Pressable }, ctx) =>
    draw(
      DataList<Sync>,
      IosUi.DataList,
      {
        label: "Skills",
        compact: ctx.variants["density"] === "compact",
        loading: ctx.state === "loading",
        more:
          ctx.state === "ready"
            ? undefined
            : { count: 20, loading: ctx.state === "loading-more", onMore: ctx.to("loading-more") }
      },
      skills.map(({ detail, due, key, level, title }) => ({
        key,
        title,
        detail,
        href: `#${key}`,
        ends: [
          draw(LevelMeter<Sync>, IosUi.LevelMeter, { skill: title, level }),
          draw(Due<Sync>, IosUi.Due, { at: inTime(due), now })
        ],
        // A row's own button. It stays pressable where the row is a link.
        ...(ctx.variants["act"] === "resume"
          ? { act: Pressable({ label: "Review", emphasis: "soft", size: "small", onPress: ctx.to(ctx.state) }) }
          : {})
      }))
    )
  )
})
