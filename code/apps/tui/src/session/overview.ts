/** A course with nothing on its stage: who teaches it, how far the learner is, and the way to start. */
import type { OpenTui } from "@effect/ui-opentui"
import { Pressable, Row, Scroll, Shortcuts, Stack, Text } from "@tutor/design-system/tui"
import type { Agent } from "@tutor/domain"
import type { CourseView } from "@tutor/core/views"
import type { DateTime } from "effect"
import { agentNames } from "@tutor/ui/logic"
import { KeyHints } from "@tutor/ui/session-stage/tui"
import { AnswerBar, PageHeader, Section } from "@tutor/ui/tui"
import { BACK, HELP } from "../keys.ts"
import { toolWords } from "@tutor/client/hostedTurn"
import { inWords } from "@tutor/client/skill"
import { SessionMessage as Message, type SessionModel, type Turn } from "./definition.ts"
import { Final } from "./ended.ts"
import type { FinalStage } from "./final.ts"
import { Sources, SOURCES_KEY, sourcesKey } from "./sources.ts"
import { BEGIN, isGoing, isHere } from "./talk.ts"
import { ANSWER } from "./update.ts"
import { type LiveCourse } from "@tutor/client/stage"

type H = OpenTui.H<Message>

const ANSWER_KEY = { key: "a", label: "Type to the tutor" } as const

/** Where the session stands, in a sentence or two. */
const standing = (agent: Agent | null) =>
  agent === null || agent === "web" || agent === "hosted"
    ? "Nobody is teaching this course right now. Start with the tutor here, or ask your own agent to teach it, and the lesson shows here."
    : `${agentNames[agent]} is teaching this course. What it shows you comes up here.`

const Skills = (h: H, { skills }: CourseView) =>
  Stack(h).children(
    skills.map(({ level, misconceptions, name, skillId }) =>
      Stack(h)
        .key(skillId)
        .children(
          Row(h, { gap: 4, justify: "between" }).children(
            Text(h).children(name),
            Text(h, { tone: "muted", nowrap: true }).children(`Level ${level} of 5`)
          ),
          misconceptions.map((code) => Text(h, { tone: "quiet" }).key(code).children(inWords(code)))
        )
    )
  )

/** One exchange in words: what the learner said, then the reply as it comes. */
const Exchange = (h: H, { id, reply, said, state, tool }: Turn) => {
  const waiting =
    state === "going" ? (toolWords(tool) ?? (reply === "" ? "The tutor is thinking" : undefined)) : undefined
  return Stack(h, { gap: 3 })
    .key(`turn-${id}`)
    .children(
      said !== BEGIN && Text(h, { tone: "quiet" }).children(`You said: ${said}`),
      reply !== "" && Text(h).children(reply),
      waiting !== undefined && Text(h, { tone: "quiet" }).children(waiting)
    )
}

export const Overview = (
  h: H,
  model: SessionModel,
  { connected, course }: LiveCourse,
  ready: { readonly final: FinalStage | null; readonly now: DateTime.Zoned }
) => {
  const { activeAgent } = course
  const here = isHere(activeAgent)
  const { talk } = model
  const going = isGoing(model)
  return Stack(h, { gap: 4 })
    .style({ flexGrow: 1, flexShrink: 1 })
    .children(
      Shortcuts(h, "keys", [...(here ? [{ ...ANSWER_KEY, onPress: Message.PressedAnswer() }] : []), sourcesKey(model)]),
      PageHeader(h, { title: course.title }),
      // With nobody teaching there is nothing live to show, but a socket on its way back still says so.
      (!connected || !here) && Row(h).children(Text(h, { tone: "quiet" }).children(connected ? "Live" : "Connecting")),
      talk.length === 0 &&
        Text(h, { tone: "quiet" }).attr("role", "status").style({ flexShrink: 0 }).children(standing(activeAgent)),
      talk.length === 0 && Final(h, model, { ...ready, course }),
      talk.length === 0
        ? Scroll(h, { label: "Skills" })
            .key("skills")
            .children(Section(h, { title: "Skills" }, Skills(h, course)))
        : Scroll(h, { label: "The lesson so far" })
            .key("talk")
            // The newest words stay in view until the learner scrolls back.
            .style({ stickyScroll: true, stickyStart: "bottom" })
            .children(Stack(h, { gap: 6 }).children(talk.map((turn) => Exchange(h, turn)))),
      here &&
        talk.length === 0 &&
        Row(h).children(
          Pressable(h, {
            label: "Start with the tutor here",
            emphasis: "primary",
            onPress: Message.PressedBegin()
          }).focused(true)
        ),
      talk.at(-1)?.state === "failed" &&
        Row(h).children(Pressable(h, { label: "Send it again", onPress: Message.PressedAgain() })),
      here &&
        AnswerBar(h, {
          key: ANSWER,
          label: "Talk to the tutor",
          placeholder: "Type what you want to say",
          value: model.draft.text,
          selection: undefined,
          sending: going,
          error: model.error ?? undefined,
          onUpdate: (text) => Message.Typed({ text }),
          onSubmit: Message.PressedSend()
        }),
      KeyHints(h, { form: "inline", keys: [...(here ? [ANSWER_KEY] : []), SOURCES_KEY, BACK, HELP] }),
      Sources(h, model, course.courseId, { cited: null, near: course.nextSkill?.name ?? null })
    )
}
