export interface MenuItem<V extends string> {
  readonly value: V
  /** What picking it does: "Remove". */
  readonly label: string
}

/** A few things to do to one thing, out of the way behind a "more" button. The page owns `open`. */
export interface MenuOptions<M, V extends string> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** What it's the menu of: "Actions for Half knowing". Screen readers hear it, and iOS writes it over the list. */
  readonly label: string
  readonly open: boolean
  readonly items: ReadonlyArray<MenuItem<V>>
  readonly onToggle: (open: boolean) => M
  /** The menu is done once something is picked, so close it too. */
  readonly onPick: (value: V) => M
}
