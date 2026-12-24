import type { Kit } from "../kit/kit.ts"
import { teacherMenu, type TeacherMenuOptions } from "./teacher-menu.logic.ts"

export const TeacherMenu = <M>(Ui: Kit<M>, o: TeacherMenuOptions<M>) => Ui.Menu(teacherMenu(o))
