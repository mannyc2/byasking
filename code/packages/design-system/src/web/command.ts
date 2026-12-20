import type { Html } from "effect/ui/html"
import { type CommandOptions, copyLabel } from "../options/command.ts"
import { Pressable } from "./action.ts"
import { Announce } from "./scroll.ts"

/** The name of a key. For a pair held together, show one `Kbd` each. */
export const Kbd = <M>(h: Html.H<M>, key: string) => h.kbd.class("p-kbd").children(key)

/** A command to run somewhere else, with Copy. */
export const Command = <M>(h: Html.H<M>, o: CommandOptions<M>) =>
  h.div
    .class("p-command")
    .attr("role", "group")
    .attr("aria-label", o.label)
    .children(
      // A block that scrolls has to take focus, or the keyboard can't reach its end.
      h.code.attr("tabindex", "0").children(o.command),
      Pressable(h, { label: copyLabel(o.copied), size: "small", emphasis: "bare", onPress: o.onCopy }),
      // Always there, so the word is read when it comes; a button that is a live region reads its name twice.
      Announce(h, { key: `copied:${o.label}`, text: o.copied ? copyLabel(true) : "" })
    )
