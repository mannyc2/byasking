import type { Native } from "@effect/ui-native"
import type { BandOptions, NoticeOptions } from "../options/notice.ts"
import { radius, space } from "../tokens.ts"
import { Pressable } from "./action.ts"
import { glyph } from "./icon.ts"
import { Announce } from "./scroll.ts"
import { Text } from "./text.ts"
import { color, ink } from "./theme.ts"

/** Words set apart in a page. */
export const Notice = <M>(h: Native.Tags<M>, o: NoticeOptions<M>) =>
  h.view
    .prop("role", "note")
    .style({
      flexDirection: "row",
      gap: space[3],
      padding: space[4],
      borderWidth: 1,
      borderColor: ink.notice,
      borderRadius: radius[2]
    })
    .children(
      h.view.style({ marginTop: 2 }).children(glyph(h, "notice", color.text)),
      h.view
        .style({ flexGrow: 1, flexShrink: 1, gap: space[1] })
        .children(
          Text(h).children(o.text),
          o.detail !== undefined && Text(h, { role: "small", tone: "quiet" }).children(o.detail),
          o.action !== undefined &&
            h.view
              .style({ marginTop: space[2], alignItems: "flex-start" })
              .children(Pressable(h, { size: "small", ...o.action }))
        )
    )

/** One line across the top of a session. VoiceOver reads it out when it appears, and again when it changes. */
export const Band = <M>(h: Native.Tags<M>, o: BandOptions<M>) =>
  h.view
    .prop("role", "status")
    .style({
      flexDirection: "row",
      alignItems: "center",
      gap: space[3],
      minHeight: 52,
      paddingVertical: space[1],
      paddingHorizontal: space[4],
      backgroundColor: color.sunken,
      borderBottomWidth: 1,
      borderBottomColor: color.line
    })
    .children(
      Text(h, { role: "label" }).style({ flexGrow: 1 }).children(o.text),
      o.action !== undefined && Pressable(h, { size: "small", ...o.action }),
      o.onClose !== undefined &&
        Pressable(h, {
          label: "Close",
          icon: "close",
          iconOnly: true,
          size: "small",
          emphasis: "bare",
          onPress: o.onClose
        }),
      Announce(h, { key: "band", text: o.text })
    )
