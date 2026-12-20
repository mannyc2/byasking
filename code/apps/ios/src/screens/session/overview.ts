/**
 * The session screen with nothing on the stage: how far the learner has got,
 * and, when nobody else teaches the course, the hosted tutor to ask. Once a
 * session the screen watched has closed, what it came to.
 */
import type { Native } from "@effect/ui-native"
import { Stack, Text } from "@tutor/design-system/native"
import type { Agent } from "@tutor/domain"
import { agentNames } from "@tutor/ui/logic"
import type { SessionSummaryContent } from "@tutor/ui/session-stage/logic"
import { AnswerBar, PageHeader } from "@tutor/ui/native"
import { SessionSummary, TutorWaiting } from "@tutor/ui/session-stage/native"
import { DateTime } from "effect"
import type { LiveCourse } from "../../services/live.ts"
import { Loading, SkillList } from "../parts.ts"
import { SessionMessage as Message, type SessionModel } from "./model.ts"
import { isHosted } from "./showing.ts"
import { TopBar, TurnReply } from "./view.ts"

type H = Native.H<Message>

/** Where the session stands, in a sentence. */
const standing = (agent: Agent | null, hosted: boolean) =>
  hosted
    ? "Ask the tutor anything about this course, and it teaches you here."
    : agent === null
      ? "No session right now. Ask your agent to teach this course, and it shows here."
      : `${agentNames[agent]} is teaching this course.`

/** How far the learner has got, while there's nothing on the stage. */
export const Overview = (h: H, model: SessionModel, { connected, course, stage }: LiveCourse) => {
  const hosted = isHosted(course)
  const thinking = model.turn?.state === "thinking"
  return Stack(h, { gap: 6 }).children(
    TopBar(h, !connected),
    PageHeader(h, { title: course.title }),
    Text(h, { tone: "quiet" }).props({ role: "summary" }).children(standing(course.activeAgent, hosted)),
    !hosted &&
      stage.sessionId !== null &&
      course.activeAgent !== null &&
      Text(h, { tone: "quiet" }).children("What it shows you comes up here. Until then, this is how far you've got."),
    hosted &&
      Stack(h, { gap: 3 }).children(
        AnswerBar(h, {
          key: "ask",
          label: "Ask the tutor",
          placeholder: "What would you like to learn?",
          value: model.draft.text,
          sending: thinking,
          error: model.error ?? undefined,
          onUpdate: (text) => Message.Typed({ text }),
          onSubmit: Message.PressedSend()
        }),
        TutorWaiting(h, { agent: "hosted", wait: thinking ? (model.slow ? "slow" : "waiting") : null }),
        TurnReply(h, model.turn)
      ),
    SkillList(h, course.skills)
  )
}

const minutesBetween = (from: DateTime.DateTime, to: DateTime.DateTime) =>
  Math.max(1, Math.round((DateTime.toEpochMillis(to) - DateTime.toEpochMillis(from)) / 60_000))

/** What the session came to, from its beats and how the course's levels moved while the screen was open. */
export const summaryOf = (model: SessionModel, { course, stage }: LiveCourse): SessionSummaryContent => {
  const worked = new Set(stage.beats.map(({ skillId }) => skillId))
  const covered = course.skills.filter(({ skillId }) => worked.has(skillId))
  const before = model.before ?? {}
  const first = stage.beats[0]
  const last = stage.beats.at(-1)
  const asked = stage.beats.slice(0, -1).filter(({ ask }) => ask !== null).length
  return {
    covered: covered.map(({ name }) => name),
    struggled: covered.filter(({ misconceptions }) => misconceptions.length > 0).map(({ name }) => name),
    next: course.nextSkill === null ? undefined : `Next time starts with ${course.nextSkill.name}.`,
    reviews: covered.flatMap(({ dueAt, name }) => (dueAt === null ? [] : [{ skill: name, at: dueAt }])),
    levels: course.skills.flatMap(({ level, name, skillId }) => {
      const from = before[skillId]
      return from === undefined || from === level ? [] : [{ skill: name, from, to: level }]
    }),
    checks: asked + (stage.pendingAnswer === null ? 0 : 1),
    minutes: first === undefined || last === undefined ? 0 : minutesBetween(first.createdAt, last.createdAt)
  }
}

/** The session closed while the screen was open: what it came to, and the way out. */
export const Ended = (h: H, model: SessionModel, live: LiveCourse) => {
  const last = live.stage.beats.at(-1)
  return Stack(h, { gap: 6 }).children(
    TopBar(h, false),
    PageHeader(h, { title: live.course.title }),
    model.now === null || last === undefined
      ? Loading(h, "Loading what the session came to")
      : SessionSummary(h, {
          key: "summary",
          size: "full",
          summary: summaryOf(model, live),
          made: { by: live.course.activeAgent ?? "hosted", at: last.createdAt, now: model.now },
          onDone: Message.Closed()
        })
  )
}
