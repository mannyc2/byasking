import type { Content, Kit } from "../kit/kit.ts"
import { noteEditor, noteMenu, type PassageNoteOptions, PassageNoteState } from "./passage-note.logic.ts"

/** The learner's note. Saved, each surface draws it with the dashed outline of everything that's theirs. */
export const PassageNote = <M>(Ui: Kit<M>, o: PassageNoteOptions<M>, saved: (text: string) => Content<M>) =>
  PassageNoteState.match(o.state, {
    Editing: ({ draft }) => {
      const { actions, field } = noteEditor(o, draft)
      return Ui.Stack({ gap: 3 })
        .key(o.key)
        .children(
          Ui.TextField(field),
          Ui.Row({ gap: 2 }).children(actions.map((action) => Ui.Pressable(action).key(action.label)))
        )
    },
    Saved: ({ text }) =>
      Ui.Block({})
        .key(o.key)
        .children(Ui.ItemMenu(noteMenu(o), saved(text)))
  })
