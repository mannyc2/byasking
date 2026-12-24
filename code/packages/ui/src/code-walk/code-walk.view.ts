import type { Kit } from "../kit/kit.ts"
import { codeEditor, codeLines, codeNote, type CodeWalkOptions } from "./code-walk.logic.ts"

const Note = <M>(Ui: Kit<M>, o: CodeWalkOptions<M>) => {
  const note = codeNote(o)
  if (note === undefined) return null
  const { about, part } = note
  const words = Ui.look(Ui.Stack({ gap: 1 }), { web: "c-codewalk-note" }).children(
    about !== undefined && Ui.Span({ role: "small", tone: "muted" }).children(about),
    Ui.Text().children(part.node.label)
  )
  return part.menu === undefined ? words : Ui.ItemMenu(part.menu, words)
}

const Editor = <M>(Ui: Kit<M>, o: Extract<CodeWalkOptions<M>, { readonly mode: "edit" }>) => {
  const { field, reset, send } = codeEditor(o)
  const tui = Ui.surface === "tui"
  // The field inherits `spellcheck`: code is full of words no dictionary has.
  const root = Ui.look(Ui.Stack({ gap: tui ? 0 : 3 }), { web: "c-codewalk-edit", attrs: { spellcheck: "false" } })
  return Ui.named(root, "group", o.scene.label).children(
    Ui.TextField(field),
    Ui.Row({ gap: tui ? 3 : 2 }).children(Ui.Pressable(send), reset !== undefined && Ui.Pressable(reset))
  )
}

export const CodeWalk = <M>(Ui: Kit<M>, o: CodeWalkOptions<M>) =>
  Ui.Stack({ gap: 4 })
    .key(o.key)
    .children(o.mode === "edit" ? Editor(Ui, o) : Ui.CodeBlock(o.scene.label, codeLines(o.scene, o)), Note(Ui, o))
