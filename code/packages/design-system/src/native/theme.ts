/**
 * The tokens as React Native styles. Every colour is a pair iOS resolves
 * when it draws, so a primitive never asks which theme is on: the system
 * setting decides, or `Appearance.setColorScheme` when the learner picks.
 *
 * The app bundles the three font families named in `tokens.ts`.
 */
import type { Native } from "@effect/ui-native"
import * as PlatformColor from "@effect/ui-native/kit/PlatformColor"
import { Record } from "effect"
import {
  dark,
  family,
  type Hue,
  inkAt,
  inkStrength,
  type InkStrength,
  light,
  type Neutrals,
  type Signals,
  tracking,
  type TypeRole,
  type
} from "../tokens.ts"

/** The neutral roles, by the names in `tokens.ts`. */
export const color: { readonly [K in keyof Neutrals]: Native.Color } = Record.map(light.neutral, (value, role) =>
  PlatformColor.dynamic({ light: value, dark: dark.neutral[role] })
)

/** Ink at less than full strength, by the names in `tokens.ts`. */
export const ink: { readonly [K in InkStrength]: Native.Color } = Record.map(inkStrength, (_, strength) =>
  PlatformColor.dynamic({ light: inkAt(light, strength), dark: inkAt(dark, strength) })
)

type NativeHue = { readonly [K in keyof Hue]: Native.Color }

/** The signal hues, by the names in `tokens.ts`. */
export const hue: { readonly [K in keyof Signals]: NativeHue } = Record.map(light.signal, (parts, kind) =>
  Record.map(parts, (value, part) => PlatformColor.dynamic({ light: value, dark: dark.signal[kind][part] }))
)

/** The tint behind what asks for a look without shouting, and the words on it. */
export const soft = { fill: hue.own.fill, text: hue.own.text }

/** How much tighter a role is set, in ems, if it is: the serif headings. */
const tracked: Partial<Record<TypeRole, number>> = tracking

const textRole = (role: TypeRole): Native.TextStyle => {
  const [size, lineHeight, weight, face] = type[role]
  const em = tracked[role]
  return {
    fontFamily: family[face],
    fontSize: size,
    lineHeight: Math.round(size * lineHeight),
    fontWeight: `${weight}`,
    ...(em === undefined ? {} : { letterSpacing: em * size })
  }
}

/** The type roles. Sizes are at the default text size; iOS scales them with Dynamic Type. */
export const textStyle: { readonly [K in TypeRole]: Native.TextStyle } = Record.map(type, (_, role) => textRole(role))

/** What a press looks like while the finger is down. */
export const pressedStyle: Native.ViewStyle = { opacity: 0.6 }

/** The kit's controls ask for a component's whole `h`, and only read its type. A primitive needs just the builders. */
export const kitHelper = <M>(h: Native.Tags<M>): Native.H<M> => h as Native.H<M>
