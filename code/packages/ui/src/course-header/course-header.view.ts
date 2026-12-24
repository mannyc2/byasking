import type { LinkKit } from "../kit/kit.ts"
import { courseActions, type CourseHeaderOptions, EDIT_COURSE } from "./course-header.logic.ts"

/** The course under its cover: its name and the ways in. Only the web has links back and to the editor. */
export const CourseHeader = <M>(Ui: LinkKit<M>, o: CourseHeaderOptions<M>) => {
  const web = Ui.surface === "web"
  return Ui.PageHeader(
    {
      title: o.title,
      emblem: o.title,
      ...(o.description !== undefined && { description: o.description }),
      ...(web && o.back !== undefined && { back: o.back })
    },
    Ui.Row({ gap: 2, wrap: true }).children(
      web &&
        o.editHref !== undefined &&
        o.viewer === "owner" &&
        Ui.NavLink({ key: "edit", label: EDIT_COURSE, href: o.editHref, emphasis: "plain", icon: "studio" }),
      courseActions(o).map((action) => Ui.Pressable(action).key(action.label))
    )
  )
}
