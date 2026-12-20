/** What a lesson with our own tutor adds around the stage: who teaches, how a turn is going, and what it costs. */
import type { AsyncResult } from "effect/reactivity"
import type { DateTime } from "effect"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { NavLink, Pressable, Row, Stack, Tabs, Text, Time } from "@tutor/design-system/web"
import type { CourseView } from "@tutor/core/views"
import { AnswerBar } from "@tutor/ui/web"
import { Page, SignInLink, SkillList } from "../pages/parts.ts"
import { AppRoute } from "../routes.ts"
import type { Board } from "./Board.ts"
import { SessionMessage as Message, type SessionModel } from "./definition.ts"
import { inPlainWords, isRunning, needsKey, type Spend, toolWords } from "./hosted.ts"
import type { LiveCourse } from "./SessionLive.ts"
import type { Showing } from "./showing.ts"
import { LessonView } from "./view.ts"

type M = Message
type H = Html.H<M>
type Content = View.Content<M, never>

/** The two ways to be taught here, over the one that's picked. The shell leaves the edge of a session page to it. */
export const TeacherTabs = (h: H, { teacher }: SessionModel, panel: Content): Content =>
  h.div
    .style({ width: "100%", maxWidth: "1168px", margin: "0 auto", padding: "var(--sp-3) var(--sp-4) var(--sp-6)" })
    .children(
      Tabs(
        h,
        {
          key: "teacher",
          label: "Who teaches",
          value: teacher,
          tabs: [
            { value: "watch", label: "Watch connected agent" },
            { value: "here", label: "Teach me here" }
          ],
          onPick: (picked) => Message.PickedTeacher({ teacher: picked })
        },
        panel
      )
    )

const keyHref = AppRoute.Settings.href({ search: { tab: "key" } })
const billingHref = AppRoute.Settings.href({ search: { tab: "billing" } })

/** How much of the month's budget is gone, in a line over the stage, with the way to go on without it. */
const SpendNotice = (h: H, { level, percentUsed, resetsAt }: Spend, now: DateTime.Zoned | null): Content =>
  Row(h, { gap: 3, wrap: true })
    .attr("role", "status")
    .children(
      Text(h, { role: "small" }).children(
        level === "exhausted"
          ? "This month's budget for the hosted tutor is used up."
          : `You've used ${percentUsed}% of this month's budget for the hosted tutor.`,
        now !== null && [" It starts over on ", Time(h, { at: resetsAt, now, form: "date", role: "small" }), "."]
      ),
      NavLink(h, { label: "Use your own model key", href: keyHref }),
      NavLink(h, { label: "See your plan", href: billingHref }),
      Pressable(h, {
        label: "Close",
        icon: "close",
        iconOnly: true,
        size: "small",
        emphasis: "bare",
        onPress: Message.ClosedSpend()
      })
    )

/** Why the last try never reached the tutor, and what to do instead. */
const Away = (h: H, { hosted }: SessionModel, courseId: CourseView["courseId"]): Content | false => {
  switch (hosted.away) {
    case null:
      return false
    case "signed-out":
      return Text(h)
        .attr("role", "alert")
        .children(
          SignInLink(h, AppRoute.Session.href({ params: { courseId } })),
          " to be taught here. What you wrote is still in the box."
        )
    case "unavailable":
      return Stack(h, { gap: 2 })
        .attr("role", "alert")
        .children(
          Text(h).children("This server has no tutor of its own yet. An agent you connect can teach this course."),
          Row(h).children(
            Pressable(h, {
              label: "Watch connected agent",
              size: "small",
              onPress: Message.PickedTeacher({ teacher: "watch" })
            })
          )
        )
  }
}

/** How the last turn is going, or how it ended when it didn't end well. */
const TurnFoot = (h: H, { hosted }: SessionModel): Content | false => {
  const turn = hosted.turns.at(-1)
  if (turn === undefined || hosted.viewing !== null) return false
  const again = Pressable(h, { label: "Send it again", size: "small", onPress: Message.SentAgain() })
  if (turn.end === null) {
    return Row(h, { gap: 3, justify: "center" }).children(
      Text(h, { role: "small", tone: "quiet" })
        .attr("role", "status")
        .children(turn.tool === null ? "" : (toolWords(turn.tool.name) ?? "")),
      Pressable(h, { label: "Stop", size: "small", emphasis: "bare", onPress: Message.StoppedTurn() })
    )
  }
  if (turn.end._tag === "Stopped") {
    return Row(h, { gap: 3, justify: "center", wrap: true }).children(
      Text(h, { role: "small", tone: "quiet" }).attr("role", "status").children("You stopped the tutor."),
      again
    )
  }
  if (turn.end._tag !== "Failed") return false
  const { error, message } = turn.end
  // The notice over the stage says this one already.
  const said = error === "BudgetExhausted" && hosted.spend?.level === "exhausted" && !hosted.spend.closed
  return Row(h, { gap: 3, justify: "center", wrap: true }).children(
    !said && Text(h).attr("role", "alert").children(inPlainWords(message)),
    !said && needsKey(error) && NavLink(h, { label: "Open Settings", href: keyHref }),
    again
  )
}

/** Before the first turn: what this is, a place to say what it should be about, and how far the learner has got. */
const Start = (h: H, model: SessionModel, { course }: LiveCourse): Content =>
  Page(h, course.title)(
    Text(h, { tone: "quiet" }).children(
      "The hosted tutor teaches you right on this page, with nothing to install. Say what you want to work on, or just start."
    ),
    Away(h, model, course.courseId),
    AnswerBar(h, {
      key: "answer",
      label: "What to work on",
      placeholder: "What do you want to work on?",
      value: model.draft.text,
      error: model.error ?? undefined,
      onUpdate: (text) => Message.Typed({ text }),
      onSubmit: Message.PressedSend()
    }),
    // Once there are words to send, sending them is the one thing to do.
    Row(h).children(
      Pressable(h, {
        label: "Start the lesson",
        emphasis: model.draft.text.trim() === "" ? "primary" : "plain",
        onPress: Message.StartedLesson()
      })
    ),
    SkillList(h, course.skills)
  )

export const HostedView = (
  h: H,
  model: SessionModel,
  live: LiveCourse,
  shown: Showing | undefined,
  board: AsyncResult.AsyncResult<Board, unknown>
): Content => {
  const { spend } = model.hosted
  return Stack(h, { gap: 4 }).children(
    spend !== null && !spend.closed && SpendNotice(h, spend, model.now),
    shown === undefined ? Start(h, model, live) : LessonView(h, model, shown, board),
    shown !== undefined && TurnFoot(h, model),
    shown !== undefined && !isRunning(model.hosted) && Away(h, model, live.course.courseId)
  )
}
