import type { Native } from "@effect/ui-native"
import { type CommandOptions, copyLabel } from "../options/command.ts"
import { radius, space } from "../tokens.ts"
import { Pressable } from "./action.ts"
import { Announce } from "./scroll.ts"
import { color, ink, textStyle } from "./theme.ts"

/** The name of a key, for a learner with a keyboard attached. */
export const Kbd = <M>(h: Native.Tags<M>, key: string) =>
  h.view
    .style({
      minWidth: 20,
      paddingHorizontal: 5,
      paddingVertical: 1,
      alignItems: "center",
      alignSelf: "flex-start",
      borderWidth: 1,
      borderColor: ink.key,
      borderRadius: radius[1]
    })
    .children(h.text.style({ ...textStyle.code, fontSize: 12, lineHeight: 16, color: color.textQuiet }).children(key))

/** A command to run somewhere else, with Copy. */
export const Command = <M>(h: Native.Tags<M>, o: CommandOptions<M>) =>
  h.view
    .style({
      flexDirection: "row",
      alignItems: "center",
      gap: space[2],
      paddingLeft: space[4],
      paddingRight: space[2],
      paddingVertical: space[1],
      backgroundColor: color.sunken,
      borderRadius: radius[2]
    })
    .children(
      h.scroll
        .horizontal()
        .style({ flexGrow: 1, flexShrink: 1 })
        .children(
          h.text
            .prop("accessibilityLabel", `${o.label}: ${o.command}`)
            .style({ ...textStyle.code, color: color.text })
            .children(o.command)
        ),
      Pressable(h, { label: copyLabel(o.copied), size: "small", emphasis: "bare", onPress: o.onCopy }),
      Announce(h, { key: `copied:${o.label}`, text: o.copied ? copyLabel(true) : "" })
    )
