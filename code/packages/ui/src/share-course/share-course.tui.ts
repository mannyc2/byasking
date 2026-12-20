import type { OpenTui } from "@effect/ui-opentui"
import { Checkbox, ChoiceGroup, Command, Dialog, Icon, Pressable, Row, Stack, Text } from "@tutor/design-system/tui"
import {
  publishButton,
  publishDialog,
  rightsBox,
  type ShareCourseOptions,
  ShareCourseState,
  shareLink,
  shareWords,
  visibilityChoices,
  visibilityOf
} from "./share-course.logic.ts"

export const ShareCourse = <M>(h: OpenTui.Tags<M>, o: ShareCourseOptions<M>) => {
  const { actions, body, dialog } = publishDialog(o)
  const link = shareLink(o)
  const publish = publishButton(o)
  const rights = rightsBox(o)
  const words = shareWords(o.state)
  return Stack(h, { gap: 4 })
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
      words !== undefined &&
        Row(h, { gap: 2, align: "start" }).children(
          ShareCourseState.is("Rejected")(o.state) && Icon(h, { name: "notice" }),
          Text(h).children(words)
        ),
      rights !== undefined && Checkbox(h, rights),
      link !== undefined && Command(h, link),
      publish !== undefined && Pressable(h, publish),
      Dialog(
        h,
        dialog,
        Text(h, { tone: "quiet" }).children(body),
        actions.map((action) => Pressable(h, action).key(action.label))
      )
    )
}
