import type { Native } from "@effect/ui-native"
import { SFSymbol } from "@effect/ui-native/kit/SFSymbol"
import { type IconName, type IconOptions, icons, iconSizeRatio } from "../options/icon.ts"
import { type TypeRole, type } from "../tokens.ts"
import { toneColor } from "./text.ts"
import { kitHelper } from "./theme.ts"

/** The SF Symbol alone, in a colour. For use inside another primitive. */
export const glyph = <M>(h: Native.Tags<M>, name: IconName, tint: Native.Color, role: TypeRole = "body") =>
  SFSymbol(kitHelper(h), {
    props: { name: icons[name].symbol, size: Math.round(type[role][0] * iconSizeRatio), tint }
  })

/** With a `label` VoiceOver reads it as a picture; without one it's left out, like the words beside it say it. */
export const Icon = <M>(h: Native.Tags<M>, o: IconOptions) =>
  glyph(h, o.name, toneColor[o.tone ?? "default"], o.role).props({
    accessible: o.label !== undefined,
    accessibilityLabel: o.label,
    role: o.label === undefined ? undefined : "img",
    accessibilityElementsHidden: o.label === undefined
  })
