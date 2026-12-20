import { CourseId } from "@tutor/domain"
import { Heading, Stack, Text } from "@tutor/design-system/web"
import { Schema } from "effect"
import { Head } from "effect/ui"
import { Html } from "effect/ui/html"

/** Wave 4 scaffold stub: implemented in full by the wave4-studio-corpora lane. */
export const StudioPage = Html.component({
  name: "StudioPage",
  props: Schema.Struct({ courseId: Schema.optional(CourseId) }),
  model: Schema.Struct({}),
  message: Schema.Never
}).make({
  init: () => ({}),
  update: {},
  head: () => [Head.title("Studio")],
  view: (h) =>
    Stack(h, { gap: 4 }).children(
      Heading(h, 1).children("Course studio"),
      Text(h, { tone: "quiet" }).children("Build a course, its skill map, and its texts.")
    )
})
