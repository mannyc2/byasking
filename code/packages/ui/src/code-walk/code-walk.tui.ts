import type { OpenTui } from "@effect/ui-opentui"
import { Code, CodeLine, pressable, pressEdges, Token } from "@tutor/design-system/tui"
import type { CodeLineView } from "./code-walk.logic.ts"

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
