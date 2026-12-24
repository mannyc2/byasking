import type { Kit } from "../kit/kit.ts"
import {
  publishButton,
  publishDialog,
  rightsBox,
  type ShareCourseOptions,
  ShareCourseState,
  shareIcon,
  shareLink,
  shareWords,
  visibilityChoices,
  visibilityOf
} from "./share-course.logic.ts"

/** What the choice came to. A terminal marks only a failure. */
const Words = <M>(Ui: Kit<M>, { state }: ShareCourseOptions<M>) => {
  const words = shareWords(state)
  if (words === undefined) return null
  if (Ui.surface === "tui" && !ShareCourseState.is("Rejected")(state)) return Ui.Text().children(words)
  return Ui.StatusLine({ words, icon: shareIcon(state), silent: true })
}

/** Who can learn from it, then only what that choice needs: the rights, the link, and the way to publish. */
export const ShareCourse = <M>(Ui: Kit<M>, o: ShareCourseOptions<M>) => {
  const { actions, body, dialog } = publishDialog(o)
  const link = shareLink(o)
  const publish = publishButton(o)
  const rights = rightsBox(o)
  const web = Ui.surface === "web"
  const button = publish !== undefined && Ui.Pressable(publish)
  return Ui.Block({ web: "c-share" })
    .key(o.key)
    .children(
      Ui.Panel(
        { label: `Sharing ${o.course}` },
        Ui.Stack({ gap: 5 }).children(
          Ui.ChoiceGroup({
            key: `${o.key}:visibility`,
            label: "Who can learn from it",
            value: visibilityOf(o.state),
            choices: visibilityChoices,
            error: o.error,
            disabled: ShareCourseState.is("Publishing")(o.state),
            onPick: o.onPick
          }),
          // Always there on the web, so a change of words is read out. A phone says it with the `Announce`.
          web ? Ui.named(Ui.Block({ web: "c-share-words" }), "status").children(Words(Ui, o)) : Words(Ui, o),
          rights !== undefined && Ui.Checkbox(rights),
          link !== undefined && Ui.Command(link),
          !web && button
        ),
        web && button !== false ? { foot: button } : {}
      ),
      !web && Ui.Announce({ text: shareWords(o.state) ?? "" }),
      Ui.Dialog(
        dialog,
        Ui.Text({ tone: "quiet" }).children(body),
        actions.map((action) => Ui.Pressable(action).key(action.label))
      )
    )
}
