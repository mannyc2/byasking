/**
 * The learner's courses. `progress` is for going on with them: a bar and words for how far along each one is, then the
 * skill it goes on with, under column heads so no row has to say "next". `lines` is for ones not begun: a name and a way
 * to start.
 */

export interface RosterCourse {
  readonly key: string
  readonly title: string
  /** The course's map. */
  readonly href: string
  /** Whether any of it has been taught. */
  readonly started: boolean
  readonly skills: number
  /** How many of the skills are learned. */
  readonly learned: number
  /** The skill to teach next, or `null` once they're all taught. */
  readonly nextSkill: string | null
  /** Its session. Left out where there's no way in from here. */
  readonly sessionHref?: string | undefined
}

export interface CourseRosterOptions {
  /** What it lists, for screen readers: "Your courses". */
  readonly label: string
  readonly layout: "progress" | "lines"
  readonly courses: ReadonlyArray<RosterCourse>
}

/** What each column holds, said once over them all. */
export const rosterColumns = ["Course", "Progress", "Next"] as const

/** What's learned and what's left. The bar over it draws the same thing. */
export const progressWords = ({
  learned,
  skills,
  started
}: Pick<RosterCourse, "learned" | "skills" | "started">): string => {
  if (!started) return skills === 1 ? "Not started, 1 skill" : `Not started, ${skills} skills`
  if (learned < skills) return `${learned} learned, ${skills - learned} to go`
  return skills === 1 ? "1 learned" : `All ${skills} learned`
}

/** The skill the session goes on with. With none left to teach, a session goes over what's known. */
export const goesOnWith = ({ nextSkill }: Pick<RosterCourse, "nextSkill">): string => nextSkill ?? "Go over it again"

/** Each course has its own way in, so a screen reader hears which course it's for and what it does. */
export const sessionName = ({
  nextSkill,
  started,
  title
}: Pick<RosterCourse, "nextSkill" | "started" | "title">): string => {
  const verb = started ? "Resume" : "Start"
  return nextSkill === null ? `${verb} ${title}` : `${verb} ${title}: ${nextSkill}`
}

/** The courses to go on with, and the ones not begun, each in the order they came. */
export const byBegun = <C extends Pick<RosterCourse, "started">>(courses: ReadonlyArray<C>) => ({
  begun: courses.filter(({ started }) => started),
  fresh: courses.filter(({ started }) => !started)
})

/** What's due in a course, in words. */
export const dueWords = (due: number): string =>
  due === 0 ? "Nothing due" : due === 1 ? "1 review due" : `${due} reviews due`
