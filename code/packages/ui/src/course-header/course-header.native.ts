import type { Native } from "@effect/ui-native"
import { Facts, Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/native"
import { PageHeader } from "../page/page.native.ts"
import { courseActions, courseFacts, type CourseHeaderOptions } from "./course-header.logic.ts"

/** The course's header. iOS leaves out the link back, since the navigation bar goes back. */
export const CourseHeader = <M>(h: Native.Tags<M>, o: CourseHeaderOptions<M>) =>
  Stack(h, { gap: 5 }).children(
    PageHeader(
      h,
      { title: o.title, ...(o.description === undefined ? {} : { description: o.description }) },
      Row(h, { gap: 2, wrap: true }).children(courseActions(o).map((action) => Pressable(h, action).key(action.label)))
    ),
    Facts(
      h,
      { layout: "columns" },
      courseFacts(o).map(({ key, label, value }) => ({
        label,
        value:
          key === "visibility" && o.visibility === "private"
            ? Row(h, { gap: 1 }).children(
                Icon(h, { name: "lock", role: "small", tone: "quiet" }),
                Text(h).children(value)
              )
            : value
      }))
    )
  )
