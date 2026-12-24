import { type ReportCourseOptions, ReportCourseState, reportReasons } from "@tutor/ui/corpus/logic"
import * as IosCorpus from "@tutor/ui/corpus/native"
import { ReportCourse } from "@tutor/ui/corpus/web"
import { axis, type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawnBehind } from "../core/draw.ts"

const states: Readonly<Record<string, ReportCourseState>> = {
  idle: ReportCourseState.Idle(),
  sending: ReportCourseState.Sending(),
  sent: ReportCourseState.Sent(),
  failed: ReportCourseState.Failed({ reason: "The report didn't go through. Try again in a minute." })
}
const report = (ctx: Ctx): ReportCourseOptions<Sync> => {
  // A report that failed had a reason, or it couldn't have been sent.
  const chosen = ctx.variants["reason"] ?? "none"
  const picked = chosen === "none" && ctx.state !== "idle" ? "rights" : chosen
  return {
    key: ctx.key("report"),
    open: ctx.state !== "closed",
    course: "Plato's Meno",
    state: states[ctx.state] ?? ReportCourseState.Idle(),
    reason: reportReasons.find(({ value }) => value === picked)?.value ?? null,
    details: picked === "none" ? "" : "The second source is a book from 2019.",
    onReason: (reason) => ctx.pick("reason", reason),
    onDetails: () => ctx.to(ctx.state),
    onSend: ctx.to("sending"),
    onClose: ctx.to("closed")
  }
}

export const reportCourseExhibit = defineExhibit({
  id: "report-course",
  title: "ReportCourse",
  group: "Components",
  summary: "Says a shared course shouldn't be there, and what happens after that.",
  code: ["ReportCourse(h, { key, open, course, state, reason, details, onReason, onDetails, onSend, onClose })"],
  variants: [axis("reason", "Reason", [{ value: "none", label: "None picked" }, ...reportReasons])],
  states: {
    idle: ["Idle", "A reason is needed. Words are welcome."],
    sending: ["Sending", "Nothing can be changed for a moment."],
    sent: ["Sent", "What happens next."],
    failed: ["Failed", "Everything that was filled in stays."],
    closed: ["Closed", "Press the button to open it."]
  },
  mcp: false,
  defaultViewport: "desktop",
  coversPage: true,
  ...drawnBehind(
    (ctx) => ({ label: "Report this course", onPress: ctx.to("idle") }),
    ReportCourse<Sync>,
    IosCorpus.ReportCourse,
    report,
    { align: "start" }
  )
})
