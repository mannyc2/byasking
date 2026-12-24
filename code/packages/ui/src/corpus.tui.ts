/** Courses, their sources, and reading them, as terminal views. The names are the same on every surface. */
import { onTui } from "./kit/kit.tui.ts"
import * as views from "./views.ts"

export { CourseBrowser } from "./course-browser/course-browser.tui.ts"
export { CourseCard } from "./course-card/course-card.tui.ts"
export { Passage } from "./passage/passage.tui.ts"
export { PassageNote } from "./passage-note/passage-note.tui.ts"
export { Reader } from "./reader/reader.tui.ts"
export { SourceList } from "./source-list/source-list.tui.ts"
export { SourcesSheet } from "./sources-sheet/sources-sheet.tui.ts"
export { StartCourse } from "./start-course/start-course.tui.ts"

export const ShareCourse = onTui(views.ShareCourse)
