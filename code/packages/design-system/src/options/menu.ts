import type { Emphasis } from "./action.ts"
import type { IconName } from "./icon.ts"

export interface MenuItem<V extends string> {
  readonly value: V
  /** What picking it does: "Remove". */
  readonly label: string
  readonly icon?: IconName
  /** What it comes to, under its label. A terminal has no room for it. */
  readonly detail?: string
  /** It's the one in use, in a menu that picks one of a few. */
  readonly picked?: boolean
}

/** The button that opens a menu, where it isn't the three dots. Its words show what's in use now: "Claude Code". */
export interface MenuTrigger {
  readonly label?: string
  readonly icon?: IconName
  readonly emphasis?: Emphasis
}

/** A few things to do to one thing, out of the way behind a "more" button. The page owns `open`. */
export interface MenuOptions<M, V extends string> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** What it's the menu of: "Actions for Half knowing". Screen readers hear it, and iOS writes it over the list. */
  readonly label: string
  readonly open: boolean
  readonly items: ReadonlyArray<MenuItem<V>>
  readonly trigger?: MenuTrigger
  readonly onToggle: (open: boolean) => M
  /** The menu is done once something is picked, so close it too. */
  readonly onPick: (value: V) => M
}

/** What the button is called: what it's the menu of, and the words on it. */
export const menuName = ({ label, trigger }: Pick<MenuOptions<never, string>, "label" | "trigger">): string =>
  trigger?.label === undefined ? label : `${label}: ${trigger.label}`
