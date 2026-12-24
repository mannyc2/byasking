import type { Native } from "@effect/ui-native"
import { Pressable, type PressableProps } from "@effect/ui-native/kit/Pressable"
import type { PressableOptions } from "../options/action.ts"
import { pressedStyle } from "./theme.ts"

export interface PressOptions<M> {
  readonly onPress: PressableOptions<M>["onPress"]
  /** A button, unless it says otherwise. */
  readonly role?: Native.ViewProps["role"]
  readonly label?: string | undefined
  readonly hint?: string | undefined
  readonly state?: Native.ViewProps["accessibilityState"]
  /** Takes no press, and says so. */
  readonly disabled?: boolean
  readonly hitSlop?: PressableProps["hitSlop"]
}

/** What a finger presses, drawn by the caller. VoiceOver stops on it once, whatever is in it. */
export const press = <M>(h: Native.Tags<M>, o: PressOptions<M>) =>
  Pressable(h, {
    onPress: o.onPress,
    props: {
      pressedStyle,
      ...(o.disabled === undefined ? {} : { disabled: o.disabled }),
      ...("hitSlop" in o ? { hitSlop: o.hitSlop } : {})
    }
  }).props({
    role: o.role ?? "button",
    accessible: true,
    accessibilityLabel: o.label,
    accessibilityHint: o.hint,
    accessibilityState: o.disabled === undefined ? o.state : { ...o.state, disabled: o.disabled }
  })
