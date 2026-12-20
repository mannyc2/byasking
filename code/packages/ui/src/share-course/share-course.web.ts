import { Checkbox, ChoiceGroup, Command, Dialog, Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import {
  publishButton,
  publishDialog,
  rightsBox,
  type ShareCourseOptions,
  shareLink,
  ShareCourseState,
  shareWords,
  visibilityChoices,
  visibilityOf
} from "./share-course.logic.ts"

export const ShareCourse = <M>(h: Html.H<M>, o: ShareCourseOptions<M>) => {
  const { actions, body, dialog } = publishDialog(o)
  const link = shareLink(o)
  const publish = publishButton(o)
  const rights = rightsBox(o)
  const words = shareWords(o.state)
  return Stack(h, { gap: 6 })
    .class("c-share")
    .key(o.key)
    .children(
      ChoiceGroup(h, {
        key: `${o.key}:visibility`,
        label: "Who can learn from it",
        value: visibilityOf(o.state),
        choices: visibilityChoices,
        error: o.error,
        disabled: ShareCourseState.is("Publishing")(o.state),
        onPick: o.onPick
      }),
      // Always there, so a change of words is read out.
      Row(h, { gap: 2, align: "start" })
        .class("c-share-words")
        .attr("role", "status")
        .children(
          ShareCourseState.is("Rejected")(o.state) && Icon(h, { name: "notice" }),
          words !== undefined && Text(h).children(words)
        ),
      rights !== undefined && Checkbox(h, rights),
      link !== undefined && Command(h, link),
      publish !== undefined && Row(h).children(Pressable(h, publish)),
      Dialog(
        h,
        dialog,
        Text(h, { tone: "quiet" }).children(body),
        actions.map((action) => Pressable(h, action).key(action.label))
      )
    )
}
