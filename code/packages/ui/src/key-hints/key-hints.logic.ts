import type { SheetOptions, Shortcut } from "@tutor/design-system/options"

/** A row of the table that binds the keys. What it sends doesn't matter here. */
export type KeyHint = Pick<Shortcut<unknown>, "key" | "mod" | "label">

interface KeyHintsShared {
  readonly keys: ReadonlyArray<KeyHint>
  /** On a Mac the modifier is Command, and elsewhere Control. */
  readonly mac?: boolean | undefined
}

/** The keys that work here. `inline` is one line under the stage; `sheet` is the same list opened over it. */
export type KeyHintsOptions<M> = KeyHintsShared &
  (
    | { readonly form: "inline" }
    | {
        readonly form: "sheet"
        /** Stable, and unique in the component that draws it. */
        readonly key: string
        readonly open: boolean
        readonly onClose: M
      }
  )

const named: Record<string, string> = {
  " ": "Space",
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Escape: "Esc"
}

/** A key as its cap shows it, with what's held first. Each is drawn as a key of its own. */
export const keyCaps = ({ key, mod }: KeyHint, mac = false): ReadonlyArray<string> => {
  const cap = named[key] ?? (key.length === 1 ? key.toUpperCase() : key)
  return mod === true ? [mac ? "⌘" : "Ctrl", cap] : [cap]
}

export const keySheet = <M>(o: {
  readonly key: string
  readonly open: boolean
  readonly onClose: M
}): SheetOptions<M> => ({
  key: o.key,
  open: o.open,
  title: "Keys",
  onClose: o.onClose
})
