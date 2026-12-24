import { OpenTuiCommand } from "@effect/ui-opentui"
import { Command, Component } from "effect/ui"

/** Copies the text, and says `copied` once the terminal has it. Where it can't, the text stays there to select by hand. */
export const copyText = <M>(text: string, copied: M) =>
  OpenTuiCommand.WriteClipboardText.make({ text }).pipe(
    Command.map(({ status }) => (status === "written" || status === "sent" ? copied : Component.noop))
  )
