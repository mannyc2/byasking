import type { IconName, NavLinkOptions, PressableOptions } from "@tutor/design-system/options"

/** One panel of rows. When there are none, show an `EmptyState` in its place. */
export interface DataListOptions<M> {
  /** What it lists: "Your courses". */
  readonly label: string
  /** One line a row, for long lists. */
  readonly compact?: boolean
  /** Nothing has arrived yet, so it holds the space of a few rows. */
  readonly loading?: boolean
  /** More rows on request, so the end of the page can still be reached. */
  readonly more?: { readonly count: number; readonly loading?: boolean; readonly onMore: M } | undefined
}

/** The one thing to do with a row. */
export interface RowGo {
  /** On the button at the row's end: "Review". */
  readonly label: string
  /** What screen readers hear, since each row has the same button: "Review Recollection". */
  readonly name: string
  readonly href: string
  readonly icon?: IconName
  /** The terminal's keyboard starts here. */
  readonly focused?: boolean
}

export interface DataListRow<Content> {
  readonly key: string
  readonly title: string
  readonly detail?: string
  /** What the row is of, at its start: a course's cover, a level, someone's initials. Only to look at. */
  readonly lead?: Content
  /** A line of small facts under the words: usually `Meta`. */
  readonly meta?: Content
  /** Makes the whole row a link. */
  readonly href?: string
  /** A button at the end that the whole row presses. For a row with no `href` or `act` of its own. */
  readonly go?: RowGo | undefined
  /**
   * What ends the row: a level, when it's due. They line up from row to row, and
   * stack on a phone. Only to read, since the row may be a link.
   */
  readonly ends?: ReadonlyArray<Content>
  /** What can be done to it: a button or two, or its menu. It stays pressable of its own where the row is a link. */
  readonly act?: Content
}

export const goLink = ({ href, icon, label }: RowGo): NavLinkOptions => ({
  label,
  href,
  emphasis: "soft",
  size: "small",
  ...(icon === undefined ? {} : { icon })
})

export const loadingRows = ["first", "second", "third"] as const

export const moreButton = <M>({
  count,
  loading = false,
  onMore
}: NonNullable<DataListOptions<M>["more"]>): PressableOptions<M> => ({
  label: loading ? "Loading more" : `Show ${count} more`,
  disabled: loading,
  onPress: onMore
})
