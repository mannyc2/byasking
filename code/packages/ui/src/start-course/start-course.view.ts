import type { ScreenLinkKit } from "../kit/kit.ts"
import {
  goalField,
  shownGuesses,
  startButton,
  type StartCourseOptions,
  StartCourseState,
  startError
} from "./start-course.logic.ts"

export const StartCourse = <M>(Ui: ScreenLinkKit<M>, o: StartCourseOptions<M>) => {
  const error = startError(o.state)
  const guesses = shownGuesses(o)
  const opening = Ui.Stack({ gap: 3 }).children(guesses.map(Ui.StatedGuess))
  return Ui.look(Ui.Stack({ gap: 6 }), { web: "c-start" })
    .key(o.key)
    .children(
      o.source === "blank"
        ? Ui.TextField(goalField(o))
        : o.shared !== undefined && Ui.CourseCard({ ...o.shared, layout: "tile" }),
      guesses.length > 0 && (Ui.surface === "web" ? Ui.named(opening, "group", "How the tutor would start") : opening),
      error !== undefined && Ui.StatusLine({ words: error }),
      Ui.Fit(Ui.Pressable(startButton(o))),
      Ui.Announce({ text: StartCourseState.is("Creating")(o.state) ? "Starting your course" : "" })
    )
}
