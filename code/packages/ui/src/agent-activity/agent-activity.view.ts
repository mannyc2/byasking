import type { ScreenLinkKit } from "../kit/kit.ts"
import {
  ACTIVITY_LABEL,
  type AgentActivityOptions,
  teacherWords,
  teachingKey,
  watchLabel
} from "./agent-activity.logic.ts"

/** The courses being taught now, each a row like the lists around it: its cover, its name, who's teaching, the way in. */
export const AgentActivity = <M>(Ui: ScreenLinkKit<M>, { teaching }: AgentActivityOptions) =>
  Ui.DataList(
    { label: ACTIVITY_LABEL },
    teaching.map((one, i) => ({
      key: teachingKey(one, i),
      title: one.course,
      detail: teacherWords(one),
      lead: Ui.Emblem({ title: one.course }),
      go: { label: "Watch", name: watchLabel(one), href: one.href, icon: "eye" }
    }))
  )
