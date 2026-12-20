import { ChoiceGroup, Dialog, Icon, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import {
  isSending,
  reportCourse,
  type ReportCourseOptions,
  reportDetails,
  reportReasons,
  sentWords
} from "./report-course.logic.ts"

export const ReportCourse = <M>(h: Html.H<M>, o: ReportCourseOptions<M>) => {
  const { actions, dialog, error, sent } = reportCourse(o)
  return Dialog(
    h,
    dialog,
    sent
      ? Text(h, { tone: "quiet" }).attr("role", "status").children(sentWords)
      : Stack(h, { gap: 5 }).children(
          ChoiceGroup(h, {
            key: `${o.key}:reason`,
            label: "What's wrong with it?",
            value: o.reason,
            choices: reportReasons,
            disabled: isSending(o),
            onPick: o.onReason
          }),
          TextField(h, reportDetails(o)),
          error !== undefined &&
            Row(h, { gap: 2, align: "start" })
              .attr("role", "alert")
              .children(Icon(h, { name: "notice" }), Text(h).children(error))
        ),
    actions.map((action, i) => Pressable(h, action).key(`action-${i}`))
  )
}
