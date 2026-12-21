import type { Native } from "@effect/ui-native"
import { Mark, Span } from "@tutor/design-system/native"
import { DataList } from "../data-list/data-list.native.ts"
import { LevelMeter } from "../level/level.native.ts"
import { type CourseRosterOptions, dueWords, rosterDetail } from "./course-roster.logic.ts"

/** On iOS each course is a row that opens it: its size and next skill under its name, its level and what's due at its end. */
export const CourseRoster = <M>(h: Native.Tags<M>, o: CourseRosterOptions) =>
  DataList<M>(
    h,
    { label: o.label },
    o.courses.map((course) => ({
      key: course.key,
      title: course.title,
      href: course.href,
      detail: rosterDetail(course),
      ends: [
        ...(course.nextSkill !== null && course.nextSkillLevel !== undefined
          ? [LevelMeter(h, { skill: course.nextSkill, level: course.nextSkillLevel })]
          : []),
        Span(h, { role: "small", tone: course.due > 0 ? "default" : "quiet", nowrap: true }).children(
          course.due > 0 ? Mark(h, { state: "attention" }).children(dueWords(course.due)) : dueWords(course.due)
        )
      ]
    }))
  )
