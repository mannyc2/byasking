import type { OpenTui } from "@effect/ui-opentui"
import {
  Code,
  CodeLine,
  pressable,
  pressEdges,
  Pressable,
  Row,
  Stack,
  Text,
  TextField,
  Token
} from "@tutor/design-system/tui"
import { ItemMenu } from "../item-menu/item-menu.tui.ts"
import { codeEditor, codeLines, type CodeLineView, codeNote, type CodeWalkOptions } from "./code-walk.logic.ts"

/** Lines of code under one name. A line the learner can point at stops the keyboard, and a picked one has ink at its edges. */
export const CodeBlock = <M>(h: OpenTui.Tags<M>, label: string, lines: ReadonlyArray<CodeLineView<M>>) =>
  Code(h, label).children(
    lines.map(({ press, selected, tokens, ...line }) =>
      pressable(h, press?.onPress)
        .key(`line-${line.number}`)
        .attr("aria-label", press?.label)
        .attr("aria-selected", press === undefined ? undefined : String(selected))
        .style({ ...pressEdges(selected), flexDirection: "column", flexShrink: 0 })
        .children(CodeLine(h, line).children(tokens.map(({ kind, text }, i) => Token(h, kind, text).key(`token-${i}`))))
    )
  )

const Note = <M>(h: OpenTui.Tags<M>, o: CodeWalkOptions<M>) => {
  const note = codeNote(o)
  if (note === undefined) return null
  const { about, part } = note
  const words = Stack(h).children(
    about !== undefined && Text(h, { tone: "muted" }).children(about),
    Text(h).children(part.node.label)
  )
  return part.menu === undefined ? words : ItemMenu(h, part.menu, words)
}

const Editor = <M>(h: OpenTui.Tags<M>, o: Extract<CodeWalkOptions<M>, { readonly mode: "edit" }>) => {
  const { field, reset, send } = codeEditor(o)
  return Stack(h)
    .attr("aria-label", o.scene.label)
    .children(
      TextField(h, field),
      Row(h, { gap: 3 }).children(Pressable(h, send), reset !== undefined && Pressable(h, reset))
    )
}

export const CodeWalk = <M>(h: OpenTui.Tags<M>, o: CodeWalkOptions<M>) =>
  Stack(h, { gap: 4 })
    .key(o.key)
    .children(o.mode === "edit" ? Editor(h, o) : CodeBlock(h, o.scene.label, codeLines(o.scene, o)), Note(h, o))
