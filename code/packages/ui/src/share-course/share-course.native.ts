import type { Native } from "@effect/ui-native"
import {
  Announce,
  Checkbox,
  ChoiceGroup,
  Command,
  Dialog,
  Icon,
  Pressable,
  Row,
  Stack,
  Text
} from "@tutor/design-system/native"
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

export const ShareCourse = <M>(h: Native.Tags<M>, o: ShareCourseOptions<M>) => {
  const { actions, body, dialog } = publishDialog(o)
  const link = shareLink(o)
  const publish = publishButton(o)
  const rights = rightsBox(o)
  const words = shareWords(o.state)
  return Stack(h, { gap: 6 })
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
          Text(h).style({ flexShrink: 1 }).children(words)
        ),
      rights !== undefined && Checkbox(h, rights),
      link !== undefined && Command(h, link),
      publish !== undefined && Pressable(h, publish),
      Announce(h, { text: words ?? "" }),
      Dialog(
        h,
        dialog,
        Text(h, { tone: "quiet" }).children(body),
        actions.map((action) => Pressable(h, action).key(action.label))
      )
    )
}
