import type { Native } from "@effect/ui-native"
import { Link as KitLink } from "@effect/ui-native/kit/Link"
import type { NavLinkOptions } from "../options/link.ts"
import { layout, space } from "../tokens.ts"
import { buttonLook } from "./action.ts"
import { glyph } from "./icon.ts"
import { color, pressedStyle, textStyle } from "./theme.ts"

/** A link to another screen. The app's router follows it, so it needs no message. */
export const NavLink = <M>(h: Native.Tags<M>, o: NavLinkOptions) => {
  const look =
    o.emphasis === undefined
      ? undefined
      : buttonLook({
          emphasis: o.emphasis,
          ...(o.size === undefined ? {} : { size: o.size })
        })
  const tint = o.current === true ? color.text : (look?.text ?? color.text)
  const picture = o.icon !== undefined && glyph(h, o.icon, tint, "label")
  return KitLink(h, { href: o.href, props: { pressedStyle } })
    .props({
      accessible: true,
      accessibilityLabel: o.label,
      accessibilityState: { selected: o.current }
    })
    .style({
      flexDirection: "row",
      alignItems: "center",
      gap: space[2],
      ...(look === undefined ? { alignSelf: "flex-start", minHeight: layout.touchTarget } : look.view),
      ...(look !== undefined && o.current === true ? { backgroundColor: color.sunken } : {}),
      ...(o.row === true ? { alignSelf: "stretch", justifyContent: "flex-start" } : {})
    })
    .children(
      o.iconAfter !== true && picture,
      o.iconOnly !== true &&
        h.text
          .style({
            ...textStyle[look === undefined ? "body" : "label"],
            color: tint,
            ...(look === undefined && o.current !== true
              ? {
                  textDecorationLine: "underline",
                  textDecorationColor: color.lineStrong
                }
              : {}),
            ...(look === undefined && o.current === true ? { fontWeight: "500" } : {})
          })
          .children(o.label),
      o.iconAfter === true && picture
    )
}
