/** What's round a lesson whoever teaches it: the bar's way out and who's teaching, and the page before it starts. */
import type { CourseView } from "@tutor/core/views"
import { ChoiceGroup, NavLink, stack } from "@tutor/design-system/web"
import { exitLink, type SessionBarOptions, teachers, teacherWords } from "@tutor/ui/session-stage/logic"
import { DataList, LevelRing, PageHeader, Panel as Sheet, Section } from "@tutor/ui/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import type { AgentList } from "@tutor/core/capabilities/agents"
import type { PlanSummary } from "@tutor/core/capabilities/billing"
import { AsyncResult } from "effect/reactivity"
import { Option } from "effect"
import { AppRoute } from "../routes.ts"
import { Panel } from "@tutor/client/sessionModel"
import { SessionMessage as Message, type SessionModel } from "./definition.ts"
import { type LiveCourse } from "@tutor/client/stage"
import { inWords } from "@tutor/client/skill"

type M = Message
type H = Html.H<M>
type Content = View.Content<M, never>

const wayOut = ({ courseId, title }: CourseView) => ({
  label: `Back to ${title}`,
  href: AppRoute.Course.href({ params: { courseId } })
})

/** Where to connect an agent: the steps are open over Today. */
export const connectHref = AppRoute.Today.href({ search: { connect: "agent" } })

/** What the page before a lesson is made from besides the course. Each is left out when it couldn't be read. */
export interface Standing {
  /** Both answers are in. What the page says first shouldn't change under the learner. */
  readonly known: boolean
  readonly agents: AgentList["agents"] | undefined
  readonly plan: PlanSummary | undefined
}

export const standingOf = ({
  agents,
  plan
}: {
  readonly agents: AsyncResult.AsyncResult<AgentList, unknown>
  readonly plan: AsyncResult.AsyncResult<PlanSummary, unknown>
}): Standing => ({
  known: !AsyncResult.isInitial(agents) && !AsyncResult.isInitial(plan),
  agents: Option.getOrUndefined(AsyncResult.value(agents))?.agents,
  plan: Option.getOrUndefined(AsyncResult.value(plan))
})

/** The part of the bar that's the same all through a lesson. */
export const barFor = (model: SessionModel, { course }: LiveCourse) =>
  ({
    course: course.title,
    exit: wayOut(course),
    teacher: {
      key: "teacher",
      teacher: model.teacher ?? "watch",
      agent: course.activeAgent,
      open: model.panel?._tag === "Teacher",
      onToggle: (open) => Message.Toggled({ panel: Panel.Teacher(), open }),
      onPick: (teacher) => Message.PickedTeacher({ teacher })
    }
  }) satisfies Partial<SessionBarOptions<M>>

/** The session's page has no sidebar, so what's on it takes the whole window. */
export const SessionFrame = (h: H, content: Content): Content => h.div.class("w-sess").children(content)

/** How far the learner has got, in prerequisite order, for as long as there's nothing on the stage. */
const Skills = (h: H, { skills }: CourseView): Content =>
  Section(
    h,
    { title: "Where you are", detail: skills.length === 1 ? "1 skill" : `${skills.length} skills` },
    DataList(
      h,
      { label: "Skills" },
      skills.map(({ level, misconceptions, name, skillId }) => ({
        key: skillId,
        title: name,
        lead: LevelRing(h, { skill: name, level, size: "small" }),
        ...(misconceptions.length === 0 ? {} : { detail: misconceptions.map(inWords).join(", ") })
      }))
    )
  )

/** Before a lesson: the course, who's to teach it, and what the one picked needs to begin. */
export const Lobby = (h: H, model: SessionModel, { course }: LiveCourse, start: Content): Content =>
  h.div.class("w-lobby").children(
    // The course heads the page, so the bar is only the way out.
    h.div.class("c-sess-bar").children(NavLink(h, exitLink(wayOut(course)))),
    stack(h.div.class("w-lobby-column"), { gap: 8 }).children(
      PageHeader(h, {
        title: course.title,
        emblem: course.title,
        description: "Pick who teaches, then start."
      }),
      Sheet(
        h,
        { label: "Who teaches" },
        stack(h.div, { gap: 5 }).children(
          ChoiceGroup(h, {
            key: "teacher",
            label: "Who teaches",
            hideLabel: true,
            layout: "segmented",
            value: model.teacher ?? "watch",
            choices: teachers.map((value) => ({
              value,
              label: teacherWords[value].short
            })),
            onPick: (teacher) => Message.PickedTeacher({ teacher })
          }),
          start
        )
      ),
      Skills(h, course)
    )
  )
