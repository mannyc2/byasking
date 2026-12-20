import * as Ios from "@tutor/design-system/native"
import { Pressable, Row } from "@tutor/design-system/web"
import { type ReportCourseOptions, ReportCourseState, reportReasons } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { ReportCourse } from "@tutor/ui/corpus/web"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

const states = {
  idle: ReportCourseState.Idle(),
  sending: ReportCourseState.Sending(),
  sent: ReportCourseState.Sent(),
  failed: ReportCourseState.Failed({ reason: "The report didn't go through. Try again in a minute." })
}
const isState = (state: string): state is keyof typeof states => state in states

const report = <M>(ctx: RenderContext<M>): ReportCourseOptions<M> => {
  // A report that failed had a reason, or it couldn't have been sent.
  const chosen = variantValue(ctx.variants, "reason", "none")
  const picked = chosen === "none" && ctx.state !== "idle" ? "rights" : chosen
  return {
    key: `report:${ctx.instance}`,
    open: ctx.state !== "closed",
    course: "Plato's Meno",
    state: isState(ctx.state) ? states[ctx.state] : states.idle,
    reason: reportReasons.find(({ value }) => value === picked)?.value ?? null,
    details: picked === "none" ? "" : "The second source is a book from 2019.",
    onReason: (reason) => ctx.onSync({ variants: { ...ctx.variants, reason } }),
    onDetails: () => ctx.onSync({ state: ctx.state }),
    onSend: ctx.onSync({ state: "sending" }),
    onClose: ctx.onSync({ state: "closed" })
  }
}

const opener = <M>(ctx: RenderContext<M>) => ({
  label: "Report this course",
  onPress: ctx.onSync({ state: "idle" })
})

export const reportCourseExhibit = defineExhibit({
  id: "report-course",
  title: "ReportCourse",
  group: "Components",
  kind: "component",
  summary: "Says a shared course shouldn't be there, and what happens after that.",
  code: ["ReportCourse(h, { key, open, course, state, reason, details, onReason, onDetails, onSend, onClose })"],
  variants: [
    {
      key: "reason",
      label: "Reason",
      defaultValue: "none",
      options: [{ value: "none", label: "None picked" }, ...reportReasons]
    }
  ],
  states: [
    { id: "idle", label: "Idle", description: "A reason is needed. Words are welcome." },
    { id: "sending", label: "Sending", description: "Nothing can be changed for a moment." },
    { id: "sent", label: "Sent", description: "What happens next." },
    { id: "failed", label: "Failed", description: "Everything that was filled in stays." },
    { id: "closed", label: "Closed", description: "Press the button to open it." }
  ],
  surfaces: ["web-desktop", "web-phone", "ios"],
  defaultViewport: "desktop",
  coversPage: true,
  renderWeb: (h, ctx) => Row(h).children(Pressable(h, opener(ctx)), ReportCourse(h, report(ctx))),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { align: "start" }).children(Ios.Pressable(h, opener(ctx)), IosCorpus.ReportCourse(h, report(ctx)))
})
