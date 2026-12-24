import type { Native } from "@effect/ui-native"
import { Meter } from "@tutor/design-system/native"
import { DataList } from "../data-list/data-list.native.ts"
import { Emblem } from "../emblem/emblem.native.ts"
import { type CourseRosterOptions, goesOnWith, progressWords } from "./course-roster.logic.ts"

/** On a phone both layouts are rows that open the course. One to go on with has its next skill and its progress below. */
export const CourseRoster = <M>(h: Native.Tags<M>, { courses, label, layout }: CourseRosterOptions) =>
  DataList<M>(
    h,
    { label },
    courses.map((course) => ({
      key: course.key,
      title: course.title,
      href: course.href,
      lead: Emblem(h, { title: course.title }),
      ...(layout === "progress"
        ? {
            detail: goesOnWith(course),
            meta: Meter(h, {
              label: `Progress in ${course.title}`,
              value: course.learned,
              max: course.skills,
              words: progressWords(course)
            })
          }
        : {})
    }))
  )
