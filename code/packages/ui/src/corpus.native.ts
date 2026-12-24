/** Courses, their sources, and reading them. The names are the same on the web and on iOS. */
import { onNative } from "./kit/kit.native.ts"
import * as views from "./views.ts"

export { Passage } from "./passage/passage.native.ts"
export { PassageNote } from "./passage-note/passage-note.native.ts"
export { Reader } from "./reader/reader.native.ts"
export { CourseCard } from "./course-card/course-card.native.ts"
export { CourseBrowser, CourseSearch } from "./course-browser/course-browser.native.ts"

export const ShareCourse = onNative(views.ShareCourse)
export const SourcesSheet = onNative(views.SourcesSheet)
export const StartCourse = onNative(views.StartCourse)
