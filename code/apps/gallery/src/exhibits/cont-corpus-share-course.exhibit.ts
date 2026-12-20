import { type ShareCourseOptions, ShareCourseState } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { ShareCourse } from "@tutor/ui/corpus/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const states = {
  private: ShareCourseState.Private(),
  link: ShareCourseState.LinkOnly(),
  rights: ShareCourseState.NeedsRightsAnswer(),
  publishing: ShareCourseState.Publishing(),
  checking: ShareCourseState.Checking(),
  public: ShareCourseState.Public(),
  rejected: ShareCourseState.Rejected({ reason: "One of its saved beats quotes a book that's still in copyright." })
}
const isState = (state: string): state is keyof typeof states => state in states

const share = <M>(ctx: RenderContext<M>): ShareCourseOptions<M> => ({
  key: `share:${ctx.instance}`,
  course: "Plato's Meno",
  state: isState(ctx.state) ? states[ctx.state] : states.rights,
  link: "https://tutor.example.com/c/platos-meno",
  copied: ctx.state === "copied",
  uploads: variantValue(ctx.variants, "uploads", "one") === "one" ? ["Lecture notes, week 3"] : [],
  mayShare: variantValue(ctx.variants, "rights", "no") === "yes",
  confirming: ctx.state === "confirming",
  onPick: (visibility) => ctx.onSync({ state: visibility === "public" ? "rights" : visibility }),
  onCopy: ctx.onSync({ state: ctx.state }),
  onRights: (mayShare) => ctx.onSync({ variants: { ...ctx.variants, rights: mayShare ? "yes" : "no" } }),
  onPublish: ctx.onSync({ state: "confirming" }),
  onConfirm: ctx.onSync({ state: "publishing" }),
  onClose: ctx.onSync({ state: "rights" })
})

export const shareCourseExhibit = defineExhibit({
  id: "share-course",
  title: "ShareCourse",
  group: "Components",
  kind: "component",
  summary: "Who can learn from a course. Going public asks first, and then it's checked.",
  code: [
    "ShareCourse(h, { key, course, state, link, copied, uploads, mayShare, confirming, onPick, onCopy, onRights, ... })"
  ],
  variants: [
    {
      key: "uploads",
      label: "The learner's uploads",
      defaultValue: "one",
      options: [
        { value: "one", label: "One" },
        { value: "none", label: "None" }
      ]
    },
    {
      key: "rights",
      label: "May share them",
      defaultValue: "no",
      options: [
        { value: "no", label: "Not said" },
        { value: "yes", label: "Yes" }
      ]
    }
  ],
  states: [
    { id: "private", label: "Private", description: "Nothing to copy and nothing to ask." },
    { id: "link", label: "Link only", description: "The link, as soon as it's picked." },
    { id: "rights", label: "Asking about rights", description: "Publish is the one primary button." },
    { id: "confirming", label: "Confirming", description: "What others will see, and that it can be undone." },
    { id: "publishing", label: "Publishing", description: "Nothing can be changed for a moment." },
    { id: "checking", label: "Being checked", description: "Who can open it in the meantime." },
    { id: "public", label: "Public", description: "Listed in Browse." },
    { id: "rejected", label: "Not listed", description: "Why, and a way to send it again." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "phone",
  coversPage: true,
  variantState: "rights",
  renderWeb: (h, ctx) => ShareCourse(h, share(ctx)),
  renderNative: (h, ctx) => IosCorpus.ShareCourse(h, share(ctx))
})
