import type { OpenTui } from "@effect/ui-opentui"
import { Facts, Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/tui"
import { PageHeader } from "../page/page.tui.ts"
import { courseActions, courseFacts, type CourseHeaderOptions } from "./course-header.logic.ts"

/** The course's header. Escape goes back from any page, so it needs no link back. */
export const CourseHeader = <M>(h: OpenTui.Tags<M>, o: CourseHeaderOptions<M>) =>
  Stack(h, { gap: 4 }).children(
    PageHeader(
      h,
      { title: o.title, ...(o.description === undefined ? {} : { description: o.description }) },
      Row(h, { gap: 3, wrap: true }).children(courseActions(o).map((action) => Pressable(h, action).key(action.label)))
    ),
    Facts(
      h,
      { layout: "columns" },
      courseFacts(o).map(({ key, label, value }) => ({
        label,
        value:
          key === "visibility" && o.visibility === "private"
            ? Row(h, { gap: 1 }).children(Icon(h, { name: "lock", tone: "quiet" }), Text(h).children(value))
            : value
      }))
    )
  )
