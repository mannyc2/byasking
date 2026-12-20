import type { VersionNoticeOptions } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { VersionNotice } from "@tutor/ui/corpus/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const notice = <M>(ctx: RenderContext<M>): VersionNoticeOptions<M> => ({
  changes: ["Two new skills on recollection", "Lamb's translation in place of Jowett's"],
  kept: "Your levels, reviews and notes stay as they are.",
  switching: ctx.state === "switching",
  onSwitch: ctx.onSync({ state: "switching" }),
  onLater: ctx.onSync({ state: "waiting" })
})

export const versionNoticeExhibit = defineExhibit({
  id: "version-notice",
  title: "VersionNotice",
  group: "Components",
  kind: "component",
  summary: "The owner changed the course. The learner's copy keeps working until they switch, or for good.",
  code: ["VersionNotice(h, { changes, kept, switching, onSwitch, onLater })"],
  variants: [],
  states: [
    { id: "waiting", label: "Waiting", description: "In the page, and never over it." },
    { id: "switching", label: "Switching", description: "For the moment it takes." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => VersionNotice(h, notice(ctx)),
  renderNative: (h, ctx) => IosCorpus.VersionNotice(h, notice(ctx))
})
