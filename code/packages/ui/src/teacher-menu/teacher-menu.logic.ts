import type { MenuOptions } from "@tutor/design-system/options"
import type { Agent } from "@tutor/domain"
import { agentNames } from "../provenance/provenance.logic.ts"

/** Who teaches: an agent the learner connected, which the page follows, or our own tutor on the page itself. */
export type Teacher = "watch" | "here"

/** `short` is for a row of choices, where a phone has no room for more. */
export const teacherWords: Record<
  Teacher,
  { readonly label: string; readonly short: string; readonly detail: string }
> = {
  watch: {
    label: "Watch connected agent",
    short: "Connected agent",
    detail: "Your own agent teaches, and what it shows you comes up here."
  },
  here: {
    label: "Teach me here",
    short: "Teach me here",
    detail: "Our tutor teaches on this page, with nothing to install."
  }
}

export const teachers: ReadonlyArray<Teacher> = ["watch", "here"]

const icons = { watch: "eye", here: "courses" } as const

export interface TeacherMenuOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly teacher: Teacher
  /** The agent that's teaching, which the button is named after. */
  readonly agent: Agent | null
  readonly open: boolean
  readonly onToggle: (open: boolean) => M
  /** The menu is done once one is picked, so close it too. */
  readonly onPick: (teacher: Teacher) => M
}

export const teacherMenu = <M>(o: TeacherMenuOptions<M>): MenuOptions<M, Teacher> => ({
  key: o.key,
  label: "Who teaches",
  open: o.open,
  trigger: {
    label: o.teacher === "here" ? "Our tutor" : o.agent === null ? "Your agent" : agentNames[o.agent],
    icon: icons[o.teacher],
    emphasis: "bare"
  },
  items: teachers.map((value) => {
    const { detail, label } = teacherWords[value]
    return { value, label, detail, icon: icons[value], picked: value === o.teacher }
  }),
  onToggle: o.onToggle,
  onPick: o.onPick
})
