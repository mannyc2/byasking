/** Code as native text: a block that scrolls sideways, with each line numbered. */
import type { Native } from "@effect/ui-native"
import { describeSignal, type Signal, signalHue } from "../options/signal.ts"
import type { CodeLineOptions, TokenKind } from "../options/stage.ts"
import { opacity, radius, space } from "../tokens.ts"
import { markLook } from "./signal.ts"
import { color, hue, textStyle } from "./theme.ts"

/** Children are `CodeLine`s. */
export const Code = <M>(h: Native.Tags<M>, label: string) =>
  h.scroll
    .horizontal()
    .prop("accessibilityLabel", label)
    .style({ backgroundColor: color.sunken, borderRadius: radius[2], flexGrow: 0 })
    .contentContainerStyle({ flexDirection: "column", minWidth: "100%", paddingVertical: space[4] })

const lineLook = (s: Signal | undefined): Native.ViewStyle => {
  const drawn = signalHue(s)
  if (drawn === undefined) return {}
  return drawn === "own"
    ? { borderWidth: 2, borderStyle: "dashed", borderColor: hue.own.line }
    : { backgroundColor: hue[drawn].fill, borderLeftWidth: 3, borderLeftColor: hue[drawn].line }
}

/** Children are `Token`s, or the line's text. What is chained lands on the text, inside the numbered row. */
export const CodeLine = <M>(h: Native.Tags<M>, o: CodeLineOptions) =>
  h.text
    .style({
      ...textStyle.code,
      color: color.text,
      ...(o.signal?.state === "conflict" ? markLook({ state: "conflict" }) : {})
    })
    .prop("accessibilityHint", describeSignal(o.signal))
    .forward((line) =>
      h.view
        .style({
          flexDirection: "row",
          gap: space[3],
          paddingRight: space[4],
          opacity: o.dimmed === true ? opacity.dimmed : 1,
          ...lineLook(o.signal)
        })
        .children(
          h.text
            .prop("accessible", false)
            .style({ ...textStyle.code, width: space[8], textAlign: "right", color: color.textMuted })
            .children(String(o.number)),
          line
        )
    )

const tokenLook = {
  keyword: { fontWeight: "500" },
  name: {},
  string: { color: color.textQuiet },
  comment: { color: color.textMuted, fontStyle: "italic" },
  plain: {}
} satisfies Record<TokenKind, Native.TextStyle>

export const Token = <M>(h: Native.Tags<M>, kind: TokenKind, value: string) =>
  h.text.style(tokenLook[kind]).children(value)
