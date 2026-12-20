/** Telling us a shared course shouldn't be there. */
import type { Choice, DialogOptions, PressableOptions, TextFieldOptions } from "@tutor/design-system/options"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"

export const ReportReason = Schema.Literals(["rights", "harmful", "misleading", "spam"])
export type ReportReason = typeof ReportReason.Type

export const ReportCourseState = UiSchema.TaggedEnum({
  Idle: {},
  Sending: {},
  Sent: {},
  /** `reason` is a sentence. */
  Failed: { reason: Schema.String }
})
export type ReportCourseState = typeof ReportCourseState.Type

export interface ReportCourseOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly open: boolean
  readonly course: string
  readonly state: ReportCourseState
  readonly reason: ReportReason | null
  readonly details: string
  readonly onReason: (reason: ReportReason) => M
  readonly onDetails: (details: string) => M
  readonly onSend: M
  readonly onClose: M
}

export const reportReasons: ReadonlyArray<Choice<ReportReason>> = [
  { value: "rights", label: "It uses work without permission" },
  { value: "harmful", label: "It's harmful or hateful" },
  { value: "misleading", label: "It teaches something false" },
  { value: "spam", label: "It's spam, or not a course" }
]

/** What happens next, once it's sent. */
export const sentWords = "Thank you. We'll look at the course, and take it down if it breaks the rules."

export const isSending = ({ state }: Pick<ReportCourseOptions<unknown>, "state">): boolean =>
  ReportCourseState.is("Sending")(state)

export const reportDetails = <M>(o: ReportCourseOptions<M>): TextFieldOptions<M> => ({
  key: `${o.key}:details`,
  label: "Tell us more, if it helps",
  multiline: true,
  value: o.details,
  disabled: isSending(o),
  onUpdate: o.onDetails
})

export const reportCourse = <M>(
  o: ReportCourseOptions<M>
): {
  readonly dialog: DialogOptions<M>
  readonly sent: boolean
  readonly error: string | undefined
  /** Cancel comes first, since that's where focus lands. */
  readonly actions: ReadonlyArray<PressableOptions<M>>
} => {
  const sent = ReportCourseState.is("Sent")(o.state)
  const sending = isSending(o)
  return {
    dialog: { key: o.key, open: o.open, title: sent ? "Report sent" : `Report ${o.course}`, onClose: o.onClose },
    sent,
    error: ReportCourseState.is("Failed")(o.state) ? o.state.reason : undefined,
    actions: sent
      ? [{ label: "Close", onPress: o.onClose }]
      : [
          { label: "Cancel", disabled: sending, onPress: o.onClose },
          {
            label: sending ? "Sending" : "Send report",
            emphasis: "primary",
            disabled: sending || o.reason === null,
            onPress: o.onSend
          }
        ]
  }
}
