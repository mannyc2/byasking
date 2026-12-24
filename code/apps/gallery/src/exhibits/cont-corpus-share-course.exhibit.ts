import { ShareCourseState } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { ShareCourse } from "@tutor/ui/corpus/web"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

const states: Readonly<Record<string, ShareCourseState>> = {
  private: ShareCourseState.Private(),
  link: ShareCourseState.LinkOnly(),
  rights: ShareCourseState.NeedsRightsAnswer(),
  publishing: ShareCourseState.Publishing(),
  checking: ShareCourseState.Checking(),
  public: ShareCourseState.Public(),
  rejected: ShareCourseState.Rejected({ reason: "One of its saved beats quotes a book that's still in copyright." })
}

export const shareCourseExhibit = defineExhibit({
  id: "share-course",
  title: "ShareCourse",
  group: "Components",
  summary: "Who can learn from a course. Going public asks first, and then it's checked.",
  code: [
    "ShareCourse(h, { key, course, state, link, copied, uploads, mayShare, confirming, onPick, onCopy, onRights, ... })"
  ],
  variants: [
    axis("uploads", "The learner's uploads", { one: "One", none: "None" }),
    axis("rights", "May share them", { no: "Not said", yes: "Yes" })
  ],
  states: {
    private: ["Private", "Nothing to copy and nothing to ask."],
    link: ["Link only", "The link, as soon as it's picked."],
    rights: ["Asking about rights", "Publish is the one primary button."],
    confirming: ["Confirming", "What others will see, and that it can be undone."],
    publishing: ["Publishing", "Nothing can be changed for a moment."],
    checking: ["Being checked", "Who can open it in the meantime."],
    public: ["Public", "Listed in Browse."],
    rejected: ["Not listed", "Why, and a way to send it again."]
  },
  mcp: false,
  defaultViewport: "phone",
  coversPage: true,
  variantState: "rights",
  ...drawn(ShareCourse<Sync>, IosCorpus.ShareCourse, (ctx) => ({
    key: ctx.key("share"),
    course: "Plato's Meno",
    state: states[ctx.state] ?? ShareCourseState.NeedsRightsAnswer(),
    link: "https://tutor.example.com/c/platos-meno",
    copied: ctx.state === "copied",
    uploads: ctx.variants["uploads"] === "one" ? ["Lecture notes, week 3"] : [],
    mayShare: ctx.variants["rights"] === "yes",
    confirming: ctx.state === "confirming",
    onPick: (visibility) => ctx.to(visibility === "public" ? "rights" : visibility),
    onCopy: ctx.to(ctx.state),
    onRights: (mayShare) => ctx.pick("rights", mayShare ? "yes" : "no"),
    onPublish: ctx.to("confirming"),
    onConfirm: ctx.to("publishing"),
    onClose: ctx.to("rights")
  }))
})
