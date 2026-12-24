/**
 * A time of day on two wheels of steps, drawn with our own parts until a Swift module brings the system's picker. It
 * takes what the web's does.
 */
import type { Native } from "@effect/ui-native"
import { Pressable as KitPressable } from "@effect/ui-native/kit/Pressable"
import { SFSymbol } from "@effect/ui-native/kit/SFSymbol"
import type { TimeFieldOptions } from "../options/entry.ts"
import { layout, opacity, radius, space } from "../tokens.ts"
import { Pressable } from "./action.ts"
import { FieldFrame } from "./field.ts"
import { Text } from "./text.ts"
import { color, kitHelper, pressedStyle } from "./theme.ts"

type Step = 1 | -1
type Style = Native.ViewStyle
const tap = layout.touchTarget
const row: Style = { flexDirection: "row", alignItems: "center" }
const square: Style = { ...row, width: tap, minHeight: tap, justifyContent: "center" }
const hidden = { accessibilityElementsHidden: true } as const

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/
const FIVE = 5
/** What a cleared time starts from when it's set again. */
const FIRST_TIME = "09:00"
const two = (n: number) => String(n).padStart(2, "0")
const wrap = (n: number, size: number) => ((n % size) + size) % size

/** "08:30" as minutes after midnight, or `undefined` when it isn't a time. */
const readTime = (text: string): number | undefined => {
  const parts = TIME.exec(text)
  return parts === null ? undefined : Number(parts[1]) * 60 + Number(parts[2])
}

/** The hour, or the minutes to the next five, turned on or back as a wheel turns: 23 goes on to 00. */
export const stepTime = (value: string | null, part: "hour" | "minute", by: Step): string => {
  const now = readTime(value ?? FIRST_TIME) ?? 0
  const [hour, minute] = [Math.floor(now / 60), now % 60]
  const next = (by > 0 ? Math.floor(minute / FIVE) + 1 : Math.ceil(minute / FIVE) - 1) * FIVE
  return part === "hour" ? `${two(wrap(hour + by, 24))}:${two(minute)}` : `${two(hour)}:${two(wrap(next, 60))}`
}

/** VoiceOver's swipe up and down, which an adjustable control answers a step at a time. */
const adjustActions = [{ name: "increment" }, { name: "decrement" }]
const actionStep: Partial<Record<string, Step>> = { increment: 1, decrement: -1 }

/** A view VoiceOver adjusts, saying its value. */
const Adjustable = <M>(h: Native.Tags<M>, label: string, text: string, disabled: boolean, onStep: (by: Step) => M) =>
  h.view
    .props({ role: "slider", accessible: true, accessibilityLabel: label, accessibilityValue: { text } })
    .props({ accessibilityActions: adjustActions, accessibilityState: { disabled } })
    .on("accessibilityAction", ({ actionName }) => {
      const by = actionStep[actionName]
      return disabled || by === undefined ? undefined : onStep(by)
    })

/** A − or a + for a finger. VoiceOver adjusts the value itself, so it skips these. */
const StepButton = <M>(h: Native.Tags<M>, by: Step, onPress: M, disabled: boolean) =>
  KitPressable(h, { onPress, props: { disabled, pressedStyle } })
    .key(by > 0 ? "more" : "less")
    .props(hidden)
    .style(square)
    .children(
      SFSymbol(kitHelper(h), {
        props: { name: by > 0 ? "plus" : "minus", size: 15, weight: "semibold", tint: color.text }
      })
    )

const wheelLook: Style = { ...row, borderWidth: 1, borderColor: color.lineStrong, borderRadius: radius[2] }

/** A time of day on two wheels of steps, hours and five minutes. Each turn sends the whole time. */
export const TimeField = <M>(h: Native.Tags<M>, o: TimeFieldOptions<M>) => {
  const disabled = o.disabled === true
  const set = o.value !== null && readTime(o.value) !== undefined ? o.value : null
  const wheel = (part: "hour" | "minute", text: string) => {
    const onStep = (by: Step) => o.onCommit(stepTime(set, part, by))
    const shown = Text(h, { role: "subheading", numeric: true }).children(text)
    const value = Adjustable(h, `${o.label}, ${part}`, text, disabled, onStep).children(shown)
    const parts = [StepButton(h, -1, onStep(-1), disabled), value, StepButton(h, 1, onStep(1), disabled)]
    return h.view.key(part).style(wheelLook).children(parts)
  }
  const clear = { label: "Clear", size: "small", emphasis: "bare", disabled, onPress: o.onCommit(null) } as const
  const wheels =
    set === null
      ? Pressable(h, { label: `Set ${o.label.toLowerCase()}`, icon: "plus", disabled, onPress: o.onCommit(FIRST_TIME) })
      : [
          wheel("hour", set.slice(0, 2)),
          Text(h, { role: "subheading" }).key("colon").props(hidden).children(":"),
          wheel("minute", set.slice(3)),
          h.view.key("clear").children(Pressable(h, clear))
        ]
  return FieldFrame(
    h,
    o,
    h.view.style({ ...row, flexWrap: "wrap", gap: space[3], opacity: disabled ? opacity.disabled : 1 }).children(wheels)
  )
}
