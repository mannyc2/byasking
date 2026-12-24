import * as IosCorpus from "@tutor/ui/corpus/native"
import { VersionNotice } from "@tutor/ui/corpus/web"
import { defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

export const versionNoticeExhibit = defineExhibit({
  id: "version-notice",
  title: "VersionNotice",
  group: "Components",
  summary: "The owner changed the course. The learner's copy keeps working until they switch, or for good.",
  code: ["VersionNotice(h, { changes, kept, switching, onSwitch, onLater })"],
  states: {
    waiting: ["Waiting", "In the page, and never over it."],
    switching: ["Switching", "For the moment it takes."]
  },
  mcp: false,
  defaultViewport: "desktop",
  ...drawn(VersionNotice<Sync>, IosCorpus.VersionNotice, (ctx) => ({
    changes: ["Two new skills on recollection", "Lamb's translation in place of Jowett's"],
    kept: "Your levels, reviews and notes stay as they are.",
    switching: ctx.state === "switching",
    onSwitch: ctx.to("switching"),
    onLater: ctx.to("waiting")
  }))
})
