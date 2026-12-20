import { Facts, Icon, Pressable, Row, Stack } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { PageHeader } from "../page/page.web.ts"
import { courseActions, courseFacts, type CourseHeaderOptions } from "./course-header.logic.ts"

/** The course's page header, and who made it, who sees it and which version, each in its own place. */
export const CourseHeader = <M>(h: Html.H<M>, o: CourseHeaderOptions<M>) =>
  Stack(h, { gap: 5 }).children(
    PageHeader(
      h,
      {
        title: o.title,
        ...(o.description === undefined ? {} : { description: o.description }),
        ...(o.back === undefined ? {} : { back: o.back })
      },
      Row(h, { gap: 2, wrap: true }).children(courseActions(o).map((action) => Pressable(h, action).key(action.label)))
    ),
    Facts(
      h,
      { layout: "columns" },
      courseFacts(o).map(({ key, label, value }) => ({
        label,
        value:
          key === "visibility" && o.visibility === "private"
            ? Row(h, { gap: 1 }).children(Icon(h, { name: "lock", role: "small", tone: "quiet" }), value)
            : value
      }))
    )
  )
