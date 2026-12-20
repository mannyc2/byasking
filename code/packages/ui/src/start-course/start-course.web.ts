import { Announce, Icon, Pressable, Row, Stack, Text, TextField } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { CourseCard } from "../course-card/course-card.web.ts"
import { StatedGuess } from "../stated-guess/stated-guess.web.ts"
import {
  goalField,
  shownGuesses,
  startButton,
  type StartCourseOptions,
  StartCourseState,
  startError
} from "./start-course.logic.ts"

export const StartCourse = <M>(h: Html.H<M>, o: StartCourseOptions<M>) => {
  const error = startError(o.state)
  const guesses = shownGuesses(o)
  return Stack(h, { gap: 6 })
    .class("c-start")
    .key(o.key)
    .children(
      o.source === "blank"
        ? TextField(h, goalField(o))
        : o.shared !== undefined && CourseCard(h, { ...o.shared, layout: "tile" }),
      guesses.length > 0 &&
        Stack(h, { gap: 3 })
          .attrs({ role: "group", "aria-label": "How the tutor would start" })
          .children(guesses.map((guess) => StatedGuess(h, guess))),
      error !== undefined &&
        Row(h, { gap: 2, align: "start" })
          .attr("role", "alert")
          .children(Icon(h, { name: "notice" }), Text(h).children(error)),
      Row(h).children(Pressable(h, startButton(o))),
      Announce(h, { text: StartCourseState.is("Creating")(o.state) ? "Starting your course" : "" })
    )
}
