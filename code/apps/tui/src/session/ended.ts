/** The session screen once the session it watched has closed, and the final check wherever the course is ready for it. */
import type { OpenTui } from "@effect/ui-opentui"
import { Scroll, Stack, Text } from "@tutor/design-system/tui"
import type { CourseView } from "@tutor/core/views"
import type { FinalCheckOptions } from "@tutor/ui/session-stage/logic"
import { FinalCheck, KeyHints, SessionSummary } from "@tutor/ui/session-stage/tui"
import { PageHeader } from "@tutor/ui/tui"
import type { DateTime } from "effect"
import { BACK, HELP } from "../keys.ts"
import { SessionMessage as Message, type SessionModel } from "./definition.ts"
import type { FinalStage } from "./final.ts"
import { type SessionRun, summaryOf } from "@tutor/client/sessionRun"

type H = OpenTui.H<Message>

/** The final check's box, for the stage the course is at. */
export const finalOptions = (
  { title }: CourseView,
  final: FinalStage,
  now: DateTime.Zoned
): FinalCheckOptions<Message> => {
  switch (final.stage) {
    case "offered":
      return { course: title, stage: "offered", questions: final.questions, onStart: Message.PressedFinal() }
    case "passed":
      return { course: title, stage: "passed", again: { at: final.again, now } }
    case "mastered":
      return { course: title, stage: "mastered" }
  }
}

/** The final check, and what came of asking for it. */
export const Final = (
  h: H,
  model: SessionModel,
  o: { readonly course: CourseView; readonly final: FinalStage | null; readonly now: DateTime.Zoned }
) =>
  o.final !== null &&
  Stack(h, { gap: 2 })
    .key("final")
    .children(
      FinalCheck(h, finalOptions(o.course, o.final, o.now)),
      model.notice !== null && Text(h).attr("role", "status").children(model.notice)
    )

/** What the session came to, with the way back to the course, and its final check once that's up. */
export const Ended = (
  h: H,
  model: SessionModel,
  run: SessionRun,
  o: { readonly course: CourseView; readonly final: FinalStage | null; readonly now: DateTime.Zoned }
) => {
  const { course, now } = o
  return Stack(h, { gap: 4 })
    .style({ flexGrow: 1, flexShrink: 1 })
    .children(
      PageHeader(h, { title: course.title }),
      Scroll(h, { label: "What the session came to" })
        .key("ended")
        .children(
          Stack(h, { gap: 6 }).children(
            SessionSummary(h, {
              key: "summary",
              size: "full",
              summary: summaryOf(run, course),
              made: { by: course.activeAgent ?? "hosted", at: run.lastAt ?? now, now },
              onDone: Message.PressedDone()
            }),
            Final(h, model, o)
          )
        ),
      KeyHints(h, { form: "inline", keys: [BACK, HELP] })
    )
}
