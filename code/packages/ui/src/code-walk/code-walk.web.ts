import { Code, CodeLine, Token } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import type { CodeLineView } from "./code-walk.logic.ts"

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
