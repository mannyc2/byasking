import { Code, CodeLine, Pressable, Row, Span, Stack, stack, Text, TextField, Token } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { ItemMenu } from "../item-menu/item-menu.web.ts"
import { codeEditor, codeLines, type CodeLineView, codeNote, type CodeWalkOptions } from "./code-walk.logic.ts"

/** Lines of code under one name. While a line is an answer, a button lies over it. */
export const CodeBlock = <M>(h: Html.H<M>, label: string, lines: ReadonlyArray<CodeLineView<M>>) =>
  Code(h, label).children(
    lines.map(({ press, selected, tokens, ...line }) =>
      CodeLine(h, line)
        .key(`line-${line.number}`)
        .children(
          tokens.map(({ kind, text }, i) => Token(h, kind, text).key(`token-${i}`)),
          press === undefined
            ? selected && h.span.class("c-codewalk-picked")
            : h.button
                .class("c-codewalk-pick")
                .attrs({ type: "button", "aria-label": press.label, "aria-pressed": selected ? "true" : "false" })
                .on("click", press.onPress)
        )
    )
  )

const Note = <M>(h: Html.H<M>, o: CodeWalkOptions<M>) => {
  const note = codeNote(o)
  if (note === undefined) return null
  const { about, part } = note
  const words = stack(h.div.class("c-codewalk-note"), { gap: 1 }).children(
    about !== undefined && Span(h, { role: "small", tone: "muted" }).children(about),
    Text(h).children(part.node.label)
  )
  return part.menu === undefined ? words : ItemMenu(h, part.menu, words)
}

const Editor = <M>(h: Html.H<M>, o: Extract<CodeWalkOptions<M>, { readonly mode: "edit" }>) => {
  const { field, reset, send } = codeEditor(o)
  return (
    stack(h.div.class("c-codewalk-edit"), { gap: 3 })
      // The field inherits it: code is full of words no dictionary has.
      .attrs({ role: "group", "aria-label": o.scene.label, spellcheck: "false" })
      .children(
        TextField(h, field),
        Row(h, { gap: 2 }).children(Pressable(h, send), reset !== undefined && Pressable(h, reset))
      )
  )
}

export const CodeWalk = <M>(h: Html.H<M>, o: CodeWalkOptions<M>) =>
  Stack(h, { gap: 4 })
    .key(o.key)
    .children(o.mode === "edit" ? Editor(h, o) : CodeBlock(h, o.scene.label, codeLines(o.scene, o)), Note(h, o))
