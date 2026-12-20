import type { Native } from "@effect/ui-native"
import { Announce, Icon, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/native"
import { CourseCard } from "../course-card/course-card.native.ts"
import { StatedGuess } from "../stated-guess/stated-guess.native.ts"
import {
  goalField,
  shownGuesses,
  startButton,
  type StartCourseOptions,
  StartCourseState,
  startError
} from "./start-course.logic.ts"

export const StartCourse = <M>(h: Native.Tags<M>, o: StartCourseOptions<M>) => {
  const error = startError(o.state)
  const guesses = shownGuesses(o)
  return Stack(h, { gap: 6 })
    .key(o.key)
    .children(
      o.source === "blank"
        ? TextField(h, goalField(o))
        : o.shared !== undefined && CourseCard(h, { ...o.shared, layout: "tile" }),
      guesses.length > 0 && Stack(h, { gap: 3 }).children(guesses.map((guess) => StatedGuess(h, guess))),
      error !== undefined &&
        Row(h, { gap: 2, align: "start" }).children(
          Icon(h, { name: "notice" }),
          Text(h).style({ flexShrink: 1 }).children(error)
        ),
      Pressable(h, startButton(o)),
      Announce(h, { text: StartCourseState.is("Creating")(o.state) ? "Starting your course" : (error ?? "") })
    )
}
