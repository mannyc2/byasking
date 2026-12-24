import type { Native } from "@effect/ui-native"
import { press } from "@tutor/design-system/native/press"
import { Code, CodeLine, Token } from "@tutor/design-system/native"
import { color } from "@tutor/design-system/native/theme"
import { radius } from "@tutor/design-system/tokens"
import type { CodeLineView } from "./code-walk.logic.ts"

/** Lines of code under one name. */
export const CodeBlock = <M>(h: Native.Tags<M>, label: string, lines: ReadonlyArray<CodeLineView<M>>) =>
  Code(h, label).children(
    lines.map(({ press: pick, selected, tokens, ...line }) => {
      const drawn = CodeLine(h, line).children(
        tokens.map(({ kind, text }, i) => Token(h, kind, text).key(`token-${i}`))
      )
      const key = `line-${line.number}`
      const ring = { borderWidth: 2, borderColor: selected ? color.text : "transparent", borderRadius: radius[1] }
      return pick === undefined
        ? h.view.key(key).style(ring).children(drawn)
        : press(h, { ...pick, state: { selected }, hitSlop: undefined })
            .key(key)
            .style(ring)
            .children(drawn)
    })
  )
