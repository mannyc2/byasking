import { Stack } from "@tutor/design-system/tui"
import { PageScroll } from "@tutor/ui/dashboard/tui"
import { LiveDot } from "@tutor/ui/tui"
import { DateTime, Duration, Effect, Option, Schedule, Stream } from "effect"
import { AsyncResult } from "effect/reactivity"
import { Subscription } from "effect/ui"
import { freshModel, SessionDefinition, SessionMessage as Message, type Turn } from "../session/definition.ts"
import { Ended } from "../session/ended.ts"
import { finalStageOf } from "../session/final.ts"
import { Overview } from "../session/overview.ts"
import { hasEnded } from "../session/run.ts"
import { liveNow, showing } from "../session/showing.ts"
import { update } from "../session/update.ts"
import { LessonView } from "../session/view.ts"
import { HostedTutor } from "../turn.ts"
import { Failure, isBroken, Screen } from "./parts.ts"

/** The text clock: a word at a time, at the pace the learner set. */
const words = (wpm: number) =>
  Subscription.make("words", [wpm], ([pace]) =>
    Stream.fromEffectSchedule(Effect.succeed(Message.SaidWord()), Schedule.spaced(Duration.millis(60_000 / pace)))
  )

/** After this long without a word from the tutor, the screen says it's taking a while. */
const tookLong = Subscription.make("slow", Stream.fromEffect(Effect.as(Effect.sleep("20 seconds"), Message.TookLong())))

/** A turn runs for as long as the screen holds it as going. Leaving the screen stops it. */
const turn = (courseId: typeof SessionDefinition.props.Type.courseId, { id, said, sessionId }: Turn) =>
  Subscription.make("turn", [id, courseId, sessionId, said], () =>
    Stream.unwrap(Effect.map(HostedTutor, (tutor) => tutor.turn({ courseId, sessionId, message: said }))).pipe(
      Stream.map((event) => Message.TurnMoved({ event }))
    )
  )

/**
 * One course while its session goes on. While the tutor has something on the stage, that's the screen: the learner
 * answers on it and looks back through it. Otherwise it's the course's skills, and the way to start.
 */
export const SessionScreen = SessionDefinition.make({
  init: () => freshModel,
  update,
  subscriptions: ({ model, props, queries: { live } }) => {
    const last = model.talk.at(-1)
    const now = liveNow(live)
    const shown = now === undefined ? undefined : showing(model, now)
    return [
      last?.state === "going" && turn(props.courseId, last),
      shown?.standing === "Playing" && shown.revealed !== undefined && words(props.wpm),
      shown?.standing === "AwaitingTutor" && !model.slow && tookLong
    ]
  },
  view: (h, model) => {
    const { live } = h.queries
    const root = Stack(h).style({ flexGrow: 1, flexShrink: 1, paddingX: 2, paddingY: 1 })
    if (isBroken(live)) {
      const retry = { onRetry: Message.PressedRetry(), retrying: live.waiting }
      return root.children(
        PageScroll(h, Screen(h, "Session", Failure(h, { ...retry, cause: live.cause, what: "this session" })))
      )
    }
    const now = liveNow(live)
    if (now === undefined) {
      return root.children(Screen(h, "Session", LiveDot(h, { words: "Connecting", connecting: true })))
    }
    // Without the learner's record there's no knowing where the final check stands, so it's left out until it comes.
    const events = Option.getOrElse(AsyncResult.value(h.queries.history), () => [])
    const ready = {
      course: now.course,
      final: finalStageOf(now.course, events, DateTime.toUtc(h.props.now)),
      now: h.props.now
    }
    if (hasEnded(model.run, now)) return root.children(Ended(h, model, model.run, ready))
    const shown = showing(model, now)
    return root.children(shown === undefined ? Overview(h, model, now, ready) : LessonView(h, model, shown, h.props))
  }
})
