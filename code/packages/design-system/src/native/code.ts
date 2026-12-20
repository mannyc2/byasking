/** Code as native text: a block that scrolls sideways, with each line numbered. */
import type { Native } from "@effect/ui-native"
import { describeSignal, type Signal, signalHue } from "../options/signal.ts"
import { type CodeLineEdit, codeLineName, type CodeLineOptions, type TokenKind } from "../options/stage.ts"
import { opacity, radius, space } from "../tokens.ts"
import { Pressable } from "./action.ts"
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

/** The field of a line the learner can change. With no Escape to press, leaving it as it was is a button. */
const LineField = <M>(h: Native.Tags<M>, o: CodeLineOptions<M>, edit: CodeLineEdit<M>) => {
  const { onCancel, onSubmit, onUpdate, value } = edit
  const input = h.input
    .value(value)
    .on("input", (typed) => onUpdate(typed.value))
    .props({
      accessibilityLabel: codeLineName(o),
      accessibilityHint: describeSignal(o.signal),
      autoCapitalize: "none",
      autoCorrect: false,
      spellCheck: false,
      ...(onSubmit === undefined ? {} : { returnKeyType: "send" }),
      hitSlop: { top: space[2], bottom: space[2] }
    })
    .style({
      ...textStyle.code,
      // A line height shifts the caret inside a single-line field on iOS.
      lineHeight: undefined,
      flexGrow: 1,
      minWidth: 240,
      height: textStyle.code.lineHeight,
      padding: 0,
      color: color.text,
      borderRadius: radius[1],
      borderBottomWidth: 1,
      borderColor: color.lineStrong,
      ...(o.signal?.state === "conflict" ? markLook({ state: "conflict" }) : {})
    })
  return [
    onSubmit === undefined ? input : input.on("submit", () => onSubmit()),
    onCancel !== undefined &&
      Pressable(h, {
        label: `Leave ${codeLineName(o).toLowerCase()} as it was`,
        icon: "close",
        iconOnly: true,
        size: "small",
        emphasis: "bare",
        onPress: onCancel
      })
  ]
}

/**
 * Children are `Token`s, or the line's text. What is chained lands on the
 * text, inside the numbered row. An editable line draws its own field there
 * instead, and takes no children.
 */
export const CodeLine = <M>(h: Native.Tags<M>, o: CodeLineOptions<M>) =>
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
          o.editable === undefined ? line : LineField(h, o, o.editable)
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
