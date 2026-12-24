import type { ScreenKit } from "../kit/kit.ts"
import {
  isSending,
  reportCourse,
  type ReportCourseOptions,
  reportDetails,
  reportReasons,
  sentWords
} from "./report-course.logic.ts"

/** The web's own words are the status. A phone reads the dialog's title with them. */
const Sent = <M>(Ui: ScreenKit<M>, title: string) => {
  const words = Ui.Text({ tone: "quiet" }).children(sentWords)
  return Ui.surface === "web"
    ? Ui.named(words, "status")
    : Ui.Stack().children(words, Ui.Announce({ text: `${title}. ${sentWords}` }))
}

export const ReportCourse = <M>(Ui: ScreenKit<M>, o: ReportCourseOptions<M>) => {
  const { actions, dialog, error, sent } = reportCourse(o)
  return Ui.Dialog(
    dialog,
    sent
      ? Sent(Ui, dialog.title)
      : Ui.Stack({ gap: 5 }).children(
          Ui.ChoiceGroup({
            key: `${o.key}:reason`,
            label: "What's wrong with it?",
            value: o.reason,
            choices: reportReasons,
            disabled: isSending(o),
            onPick: o.onReason
          }),
          Ui.TextField(reportDetails(o)),
          error !== undefined && Ui.StatusLine({ words: error })
        ),
    actions.map((action, i) => Ui.Pressable(action).key(`action-${i}`))
  )
}
