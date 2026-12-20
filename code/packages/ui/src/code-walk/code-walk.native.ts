import type { Native } from "@effect/ui-native"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { Code, CodeLine, Pressable, Row, Stack, Text, TextField, Token } from "@tutor/design-system/native"
import { color, pressedStyle } from "@tutor/design-system/native/theme"
import { radius } from "@tutor/design-system/tokens"
import { ItemMenu } from "../item-menu/item-menu.native.ts"
import { codeEditor, codeLines, type CodeLineView, codeNote, type CodeWalkOptions } from "./code-walk.logic.ts"

/** Lines of code under one name. */
export const CodeBlock = <M>(h: Native.Tags<M>, label: string, lines: ReadonlyArray<CodeLineView<M>>) =>
  Code(h, label).children(
    lines.map(({ press, selected, tokens, ...line }) => {
      const drawn = CodeLine(h, line).children(
        tokens.map(({ kind, text }, i) => Token(h, kind, text).key(`token-${i}`))
      )
      const key = `line-${line.number}`
      const ring = { borderWidth: 2, borderColor: selected ? color.text : "transparent", borderRadius: radius[1] }
      return press === undefined
        ? h.view.key(key).style(ring).children(drawn)
        : KitPressable(h, { onPress: press.onPress, props: { pressedStyle, hitSlop: undefined } })
            .key(key)
            .props({
              role: "button",
              accessible: true,
              accessibilityLabel: press.label,
              accessibilityState: { selected }
            })
            .style(ring)
            .children(drawn)
    })
  )

const Note = <M>(h: Native.Tags<M>, o: CodeWalkOptions<M>) => {
  const note = codeNote(o)
  if (note === undefined) return null
  const { about, part } = note
  const words = Stack(h, { gap: 1 }).children(
    about !== undefined && Text(h, { role: "small", tone: "muted" }).children(about),
    Text(h).children(part.node.label)
  )
  return part.menu === undefined ? words : ItemMenu(h, part.menu, words)
}

const Editor = <M>(h: Native.Tags<M>, o: Extract<CodeWalkOptions<M>, { readonly mode: "edit" }>) => {
  const { field, reset, send } = codeEditor(o)
  return Stack(h, { gap: 3 })
    .props({ role: "group", accessibilityLabel: o.scene.label })
    .children(
      TextField(h, field),
      Row(h, { gap: 2 }).children(Pressable(h, send), reset !== undefined && Pressable(h, reset))
    )
}

export const CodeWalk = <M>(h: Native.Tags<M>, o: CodeWalkOptions<M>) =>
  Stack(h, { gap: 4 })
    .key(o.key)
    .children(o.mode === "edit" ? Editor(h, o) : CodeBlock(h, o.scene.label, codeLines(o.scene, o)), Note(h, o))
