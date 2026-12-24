/** Things you press. Each is one line high, stops the Tab key, and is pressed with Enter, Space or the mouse. */
import type { OpenTui } from "@effect/ui-opentui"
import type { Emphasis, PressableOptions } from "../options/action.ts"
import { iconGlyph } from "./icon.ts"
import { keyCap } from "./keys.ts"
import { attribute, color, type ColorRole, ink } from "./theme.ts"

/** What a terminal can add to a button: the key that presses it, drawn after its words. */
export interface TerminalPressableOptions<M> extends PressableOptions<M> {
  readonly shortcut?: string
}

export const emphasisLook = {
  primary: { bg: color.action, fg: color.onAction, key: color.onAction, fill: undefined },
  danger: { bg: color.danger, fg: color.onDanger, key: color.onDanger, fill: undefined },
  soft: { bg: ink.key, fg: color.action, key: color.textMuted, fill: ink.bar },
  plain: { bg: ink.key, fg: color.text, key: color.textMuted, fill: ink.bar },
  bare: { bg: "transparent", fg: color.textQuiet, key: color.textMuted, fill: ink.key }
} as const satisfies Record<
  Emphasis,
  Readonly<Record<"bg" | "fg" | "key" | "fill", ColorRole | "transparent" | undefined>>
>

const edge = "┃"

/** A bar on each side, seen only while it has the keyboard: the terminal's own way of drawing focus. */
export const focusEdges = (bg: ColorRole | "transparent") => ({
  border: ["left", "right"] as Array<"left" | "right">,
  customBorderChars: {
    topLeft: edge,
    topRight: edge,
    bottomLeft: edge,
    bottomRight: edge,
    horizontal: edge,
    vertical: edge,
    topT: edge,
    bottomT: edge,
    leftT: edge,
    rightT: edge,
    cross: edge
  },
  borderColor: bg,
  focusedBorderColor: color.focus
})

/** The edges of a row that can be picked: ink once it is, and the focus colour while it has the keyboard. */
export const pressEdges = (picked: boolean) => ({
  ...focusEdges("transparent"),
  ...(picked ? { borderColor: color.text } : {})
})

const isPress = (payload: OpenTui.KeyPayload): boolean =>
  (payload.key === "return" || payload.key === "space") && !payload.ctrl && !payload.meta && !payload.repeat

/** The prop that gives a box its fill while it has the keyboard. The app's host draws it. */
export const FOCUS_FILL = "focusFill"

/** Makes a box something to press: it takes the keyboard, and Enter, Space and a click all send `onPress`. */
export const pressable = <M>(h: OpenTui.Tags<M>, onPress: M | undefined, fill?: ColorRole) =>
  onPress === undefined
    ? h.box
    : h.box
        .prop(FOCUS_FILL, fill)
        .style({ focusable: true })
        .on("mousedown", onPress)
        .on("keydown", (payload) => (isPress(payload) ? onPress : undefined), { preventDefault: true })

export const Pressable = <M>(h: OpenTui.Tags<M>, o: TerminalPressableOptions<M>) => {
  const look = emphasisLook[o.emphasis ?? "plain"]
  const disabled = o.disabled === true
  const on = o.pressed === true
  const glyph = on ? "●" : o.icon === undefined ? undefined : iconGlyph[o.icon]
  return pressable(h, disabled ? undefined : o.onPress, look.fill)
    .attr("aria-label", o.label)
    .style({
      ...focusEdges(look.bg),
      flexDirection: "row",
      flexShrink: 0,
      alignSelf: "flex-start",
      height: 1,
      columnGap: 1,
      backgroundColor: look.bg
    })
    .children(
      h.text
        .style({
          fg: disabled ? color.textWaiting : look.fg,
          attributes: on || o.emphasis === "primary" || o.emphasis === "danger" ? attribute.bold : attribute.none,
          wrapMode: "none"
        })
        .children(
          [glyph, o.iconOnly === true && glyph !== undefined ? undefined : o.label]
            .filter((part) => part !== undefined)
            .join(" ")
        ),
      o.shortcut !== undefined &&
        h.text.style({ fg: disabled ? color.textWaiting : look.key, wrapMode: "none" }).children(keyCap(o.shortcut))
    )
}
