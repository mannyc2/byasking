/** Courses, their sources, and reading them. The names are the same on the web and on iOS. */
import { onWeb } from "./kit/kit.web.ts"
import * as views from "./views.ts"

export { Passage } from "./passage/passage.web.ts"
export { PassageNote } from "./passage-note/passage-note.web.ts"
export { Reader } from "./reader/reader.web.ts"
export { CourseCard } from "./course-card/course-card.web.ts"
export { CourseBrowser, CourseSearch } from "./course-browser/course-browser.web.ts"

export const ShareCourse = onWeb(views.ShareCourse)
export const SourcesSheet = onWeb(views.SourcesSheet)
export const StartCourse = onWeb(views.StartCourse)
