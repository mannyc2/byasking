import type { OpenTui } from "@effect/ui-opentui"
import { Icon, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/tui"
import { CourseCard } from "../course-card/course-card.tui.ts"
import { StatedGuess } from "../stated-guess/stated-guess.tui.ts"
import { goalField, shownGuesses, startButton, type StartCourseOptions, startError } from "./start-course.logic.ts"

export const StartCourse = <M>(h: OpenTui.Tags<M>, o: StartCourseOptions<M>) => {
  const error = startError(o.state)
  const guesses = shownGuesses(o)
  return Stack(h, { gap: 4 })
    .key(o.key)
    .children(
      o.source === "blank"
        ? TextField(h, goalField(o))
        : o.shared !== undefined && CourseCard(h, { ...o.shared, layout: "tile", list: o.key }),
      guesses.map((guess) => StatedGuess(h, { ...guess, hotkeys: guesses.length === 1 })),
      error !== undefined &&
        Row(h, { gap: 2, align: "start" }).children(Icon(h, { name: "notice" }), Text(h).children(error)),
      Pressable(h, startButton(o))
    )
}
