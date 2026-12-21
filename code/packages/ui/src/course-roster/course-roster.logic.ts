/**
 * The learner's courses as one ruled sheet: each row says how big the course is, the skill it teaches next and how
 * far along that is, what's due, and the ways in. Rows line up in columns on a wide window and stack on a phone.
 */
import type { Level } from "@tutor/domain"

export interface RosterCourse {
  readonly key: string
  readonly title: string
  /** The course's map. */
  readonly href: string
  readonly skills: number
  /** Reviews due now. */
  readonly due: number
  /** The skill to teach next, or `null` once they're all taught. */
  readonly nextSkill: string | null
  /** Where the learner is in that skill. */
  readonly nextSkillLevel?: Level | undefined
  /** Its session. Left out where there's no way in from here. */
  readonly sessionHref?: string | undefined
  /** The studio, on a course of the learner's own. */
  readonly studioHref?: string | undefined
}

export interface CourseRosterOptions {
  /** What it lists, for screen readers: "Your courses". */
  readonly label: string
  readonly courses: ReadonlyArray<RosterCourse>
}

/** The columns, as the head of the sheet names them. A phone stacks each row, so it has no head. */
export const ROSTER_COLUMNS = ["Course", "Up next", "Reviews"] as const

export const skillsWords = (skills: number): string => (skills === 1 ? "1 skill" : `${skills} skills`)

/** Nothing due is said quietly, so only a course that needs a look stands out. */
export const ROSTER_CLEAR = "Clear"

export const ALL_TAUGHT = "Every skill is taught"

/**
 * What the session link does: review what's due, go on with a course already begun, or begin one. A course is begun
 * once its next skill has a level, or once every skill has been taught.
 */
export const sessionVerb = ({ due, nextSkill, nextSkillLevel }: RosterCourse): "Review" | "Resume" | "Play" => {
  if (due > 0) return "Review"
  return nextSkill === null || (nextSkillLevel ?? 0) > 0 ? "Resume" : "Play"
}

/** Each row has its own Map and session link, so a screen reader hears which course each one is for. */
export const rosterNames = (course: RosterCourse) => ({
  map: `Map of ${course.title}`,
  session: `${sessionVerb(course)} ${course.title}`,
  studio: `Edit ${course.title} in Studio`
})

/** Enough to draw a row: the counts the sheet's columns need. A course list without them stays a plain list. */
export const isRosterCourse = <C extends { readonly skills?: number | undefined; readonly due?: number | undefined }>(
  course: C
): course is C & { readonly skills: number; readonly due: number } =>
  course.skills !== undefined && course.due !== undefined

/** The sheet in a sentence: "11 skills across 3 courses". */
export const rosterSummary = (courses: ReadonlyArray<Pick<RosterCourse, "skills">>): string => {
  const skills = skillsWords(courses.reduce((sum, { skills }) => sum + skills, 0))
  return courses.length === 1 ? `${skills} in one course.` : `${skills} across ${courses.length} courses.`
}

/** What's due in a course, in words, for a surface that has no column headed "Reviews". */
export const dueWords = (due: number): string =>
  due === 0 ? "Nothing due" : due === 1 ? "1 review due" : `${due} reviews due`

/** A row's second line where there are no columns: how big the course is and what's next. */
export const rosterDetail = ({ nextSkill, skills }: Pick<RosterCourse, "nextSkill" | "skills">): string =>
  nextSkill === null ? `${skillsWords(skills)}. ${ALL_TAUGHT}.` : `${skillsWords(skills)}. Up next is ${nextSkill}.`
