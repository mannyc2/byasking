/** What a lesson with our own tutor adds around the stage: who teaches, how a turn is going, and what it costs. */
import type { AsyncResult } from "effect/reactivity"
import type { DateTime } from "effect"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { NavLink, Pressable, Row, stack, Stack, Text, Time } from "@tutor/design-system/web"
import type { PlanSummary } from "@tutor/core/capabilities/billing"
import type { CourseView } from "@tutor/core/views"
import { AnswerBar } from "@tutor/ui/web"
import { SignInLink } from "../pages/parts.ts"
import { AppRoute } from "../routes.ts"
import type { Board } from "./Board.ts"
import { SessionMessage as Message, type SessionModel } from "./definition.ts"
import { inPlainWords, isRunning, needsKey, type Spend } from "./hosted.ts"
import { connectHref, Lobby, type Standing } from "./lobby.ts"
import type { Showing } from "./showing.ts"
import { LessonView } from "./view.ts"
import { toolWords } from "@tutor/client/hostedTurn"
import { type LiveCourse } from "@tutor/client/stage"

type M = Message
type H = Html.H<M>
type Content = View.Content<M, never>

const keyHref = AppRoute.Settings.href({ search: { tab: "connections" } })
const billingHref = AppRoute.Settings.href({ search: { tab: "billing" } })

/** How much of the month's budget is gone, in a line over the stage, with the way to go on without it. */
const SpendNotice = (h: H, { level, percentUsed, resetsAt }: Spend, now: DateTime.Zoned | null): Content =>
  Row(h, { gap: 3, wrap: true })
    .class("w-spend")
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

/** How the last turn is going, or how it ended when it didn't end well. `stop` where the answer has no button for it. */
const TurnNews = (h: H, { hosted }: SessionModel, stop: boolean): Content | false => {
  const turn = hosted.turns.at(-1)
  if (turn === undefined || hosted.viewing !== null) return false
  const again = Pressable(h, {
    label: "Send it again",
    icon: "replay",
    size: "small",
    onPress: Message.SentAgain()
  })
  if (turn.end === null) {
    const doing = turn.tool === null ? undefined : toolWords(turn.tool.name)
    return (
      (doing !== undefined || stop) &&
      Row(h, { gap: 3 })
        .key("turn")
        .children(
          Text(h, { role: "small", tone: "quiet" })
            .attr("role", "status")
            .children(doing ?? ""),
          stop &&
            Pressable(h, {
              label: "Stop",
              icon: "stop",
              size: "small",
              onPress: Message.StoppedTurn()
            })
        )
    )
  }
  if (turn.end._tag === "Stopped") {
    return Row(h, { gap: 3, wrap: true })
      .key("turn")
      .children(
        Text(h, { role: "small", tone: "quiet" }).attr("role", "status").children("You stopped the tutor."),
        again
      )
  }
  if (turn.end._tag !== "Failed") return false
  const { error, message } = turn.end
  // The notice over the stage says this one already.
  const said = error === "BudgetExhausted" && hosted.spend?.level === "exhausted" && !hosted.spend.closed
  return Row(h, { gap: 3, wrap: true })
    .key("turn")
    .children(
      !said && Text(h).attr("role", "alert").children(inPlainWords(message)),
      !said && error === "NotEntitled" && NavLink(h, { label: "See plans", href: billingHref }),
      !said && needsKey(error) && NavLink(h, { label: "Use your own model key", href: keyHref }),
      again
    )
}

/** Why nobody pays for a lesson here now, and what would. */
const whyUnpaid = (plan: PlanSummary): string => {
  if (plan.status === "past_due") {
    return "Your last payment didn't go through, so our tutor is waiting. Update your card, or use your own model key."
  }
  return plan.spend.exhausted
    ? "This month's budget for our tutor is used up. It starts over on the 1st, and your own model key can run it until then."
    : "Lessons with our tutor need the paid plan or your own model key."
}

/** In place of a lesson that would be refused: what it needs, and the way that costs nothing. */
const Unpaid = (h: H, plan: PlanSummary, agents: Standing["agents"]): Content => {
  const late = plan.status === "past_due"
  return Stack(h, { gap: 4 }).children(
    Text(h, { tone: "quiet" }).children(
      `${whyUnpaid(plan)} An agent you already use, such as Claude Code, can teach you this course for free.`
    ),
    Row(h, { gap: 4, wrap: true }).children(
      late || agents === undefined || agents.length > 0
        ? NavLink(h, { label: late ? "Update your card" : "See plans", href: billingHref, emphasis: "primary" })
        : NavLink(h, { label: "Connect an agent", href: connectHref, emphasis: "primary" }),
      !late && agents?.length === 0 && NavLink(h, { label: "See plans", href: billingHref }),
      NavLink(h, { label: "Use your own model key", href: keyHref })
    )
  )
}

/** Before the first turn: a place to say what it should be about, or a button to just begin. */
const Start = (h: H, model: SessionModel, live: LiveCourse, { agents, plan }: Standing): Content => {
  if (plan?.pays === null) return Lobby(h, model, live, Unpaid(h, plan, agents))
  return Lobby(
    h,
    model,
    live,
    Stack(h, { gap: 4 }).children(
      Text(h, { tone: "quiet" }).children(
        plan?.pays === "free"
          ? "Your first lesson is free, right on this page. There's nothing to install and no card to enter. Say what you want to work on, or just start."
          : "Our tutor teaches you right on this page, with nothing to install. Say what you want to work on, or just start."
      ),
      Away(h, model, live.course.courseId),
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
          size: "large",
          emphasis: model.draft.text.trim() === "" ? "primary" : "plain",
          onPress: Message.StartedLesson()
        })
      )
    )
  )
}

export const HostedView = (
  h: H,
  model: SessionModel,
  live: LiveCourse,
  shown: Showing | undefined,
  board: AsyncResult.AsyncResult<Board, unknown>,
  standing: Standing
): Content => {
  const { spend } = model.hosted
  // With choices to press there's no box to type in, so no button there that stops a turn.
  const noBox = shown?.on.beat.ask?._tag === "Choice"
  return stack(h.div.class("w-lesson"), { gap: 3 }).children(
    spend !== null && !spend.closed && SpendNotice(h, spend, model.now),
    shown === undefined
      ? Start(h, model, live, standing)
      : LessonView(
          h,
          model,
          shown,
          board,
          h.div
            .class("w-turn")
            .children(TurnNews(h, model, noBox), !isRunning(model.hosted) && Away(h, model, live.course.courseId))
        )
  )
}
