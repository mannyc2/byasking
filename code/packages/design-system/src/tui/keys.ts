/**
 * Keys. The thing opened last answers first: a menu hears Escape before the
 * page under it, and a question hears 1 before the app's own 1. OpenTUI asks
 * its listeners oldest first, so the app's host turns the order round with
 * `newestFirst`.
 */
import type { OpenTuiSubscription as Subs } from "@effect/ui-opentui"
import * as OpenTui from "@effect/ui-opentui/OpenTui"
import type * as OpenTuiKeyboard from "@effect/ui-opentui/OpenTuiKeyboard"
import * as OpenTuiSubscription from "@effect/ui-opentui/OpenTuiSubscription"
import { Schema } from "effect"
import { UiSchema } from "effect/ui"
import type { Shortcut } from "../options/shortcut.ts"
import { helper } from "./theme.ts"

type Hear = (payload: never, preventDefault: () => void) => void

/** The same events, each heard by the newest listener first. One that cancels a key keeps it from the older ones. */
export const newestFirst = (events: Subs.GlobalEvents): Subs.GlobalEvents => {
  const stacks = new Map<string, { readonly listeners: Array<Hear>; readonly stop: () => void }>()
  return {
    listen: (event, listener) => {
      const open = () => {
        const listeners: Array<Hear> = []
        const stop = events.listen(event, (payload, preventDefault) => {
          const state = { defaultPrevented: payload.defaultPrevented }
          const prevent = () => {
            state.defaultPrevented = true
            preventDefault()
          }
          for (const each of listeners.toReversed()) {
            // SAFETY: a stack holds only listeners of its own event, so the payload is the one each was written for.
            if (listeners.includes(each)) each({ ...payload, ...state } as never, prevent)
          }
        })
        const made = { listeners, stop }
        stacks.set(event, made)
        return made
      }
      const { listeners, stop } = stacks.get(event) ?? open()
      listeners.push(listener)
      return () => {
        const at = listeners.indexOf(listener)
        if (at === -1) return
        listeners.splice(at, 1)
        if (listeners.length > 0) return
        stop()
        stacks.delete(event)
      }
    }
  }
}

const named: Readonly<Record<string, string>> = {
  " ": "space",
  Enter: "return",
  ArrowLeft: "left",
  ArrowRight: "right",
  ArrowUp: "up",
  ArrowDown: "down",
  PageUp: "pageup",
  PageDown: "pagedown"
}

/** What a terminal calls a key the shared tables name as a browser does. */
export const terminalKey = (key: string): string => named[key] ?? key.toLowerCase()

const isCapital = (key: string) => /^[A-Z]$/.test(key)

/** A shared shortcut as the terminal's keyboard table takes it. */
export const shortcutRow = <M>(shortcut: Shortcut<M>): OpenTuiKeyboard.Shortcut<M> => ({
  key: terminalKey(shortcut.key),
  message: shortcut.onPress,
  ...(isCapital(shortcut.key) ? { shift: true } : {}),
  ...(shortcut.mod === true ? { mod: true } : {}),
  ...(shortcut.whileTyping === true ? { whileTyping: true } : {})
})

const arrows: Readonly<Record<string, string>> = { left: "←", right: "→", up: "↑", down: "↓" }

/** How a key is written in a hint: "Esc", "Enter", "←", "h". */
export const keyCap = (key: string): string => {
  const name = terminalKey(key)
  if (name === "escape") return "Esc"
  if (name === "return") return "Enter"
  if (name === "space") return "Space"
  if (name === "tab") return "Tab"
  return arrows[name] ?? key
}

const Pressed = UiSchema.TaggedEnum({ Pressed: { at: Schema.Int } })

const Listener = OpenTui.component({
  name: "Shortcuts",
  props: Schema.Struct({
    keys: Schema.Array(Schema.Struct({ key: Schema.String, mod: Schema.Boolean, whileTyping: Schema.Boolean }))
  }),
  model: Schema.Null,
  message: Pressed,
  events: Pressed
}).make({
  init: () => null,
  update: { Pressed: ($, { at }) => $.emit(Pressed.Pressed({ at })) },
  subscriptions: ({ props: { keys } }) => [
    OpenTuiSubscription.shortcuts(
      keys.map((key, at) => shortcutRow({ ...key, label: key.key, onPress: Pressed.Pressed({ at }) }))
    )
  ],
  // Out of the flow, so it takes none of its parent's gap.
  view: (h) => h.box.style({ position: "absolute", width: 0, height: 0 })
})

/**
 * Keys that work while the thing they're drawn in is on the screen, heard before anything that was there earlier.
 * It draws nothing. The footer, or a badge on the button that does the same, says which keys they are.
 */
export const Shortcuts = <M>(h: OpenTui.Tags<M>, key: string, shortcuts: ReadonlyArray<Shortcut<M>>) =>
  Listener(helper(h), {
    key,
    props: {
      keys: shortcuts.map((each) => ({
        key: each.key,
        mod: each.mod === true,
        whileTyping: each.whileTyping === true
      }))
    },
    onEmit: { Pressed: ({ at }) => shortcuts[at]?.onPress }
  })

/** Escape does this while the thing it's drawn in is open. */
export const OnEscape = <M>(h: OpenTui.Tags<M>, message: M, key = "escape") =>
  Shortcuts(h, key, [{ key: "Escape", label: "Close", onPress: message, whileTyping: true }])
