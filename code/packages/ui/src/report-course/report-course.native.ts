import type { Native } from "@effect/ui-native"
import {
  Announce,
  ChoiceGroup,
  Dialog,
  Icon,
  Pressable,
  Row,
  Stack,
  Text,
  TextField
} from "@tutor/design-system/native"
import {
  isSending,
  reportCourse,
  type ReportCourseOptions,
  reportDetails,
  reportReasons,
  sentWords
} from "./report-course.logic.ts"

export const ReportCourse = <M>(h: Native.Tags<M>, o: ReportCourseOptions<M>) => {
  const { actions, dialog, error, sent } = reportCourse(o)
  return Dialog(
    h,
    dialog,
    sent
      ? Stack(h).children(
          Text(h, { tone: "quiet" }).children(sentWords),
          Announce(h, { text: `${dialog.title}. ${sentWords}` })
        )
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
            Row(h, { gap: 2, align: "start" }).children(
              Icon(h, { name: "notice" }),
              Text(h).style({ flexShrink: 1 }).children(error),
              Announce(h, { text: error })
            )
        ),
    actions.map((action, i) => Pressable(h, action).key(`action-${i}`))
  )
}
