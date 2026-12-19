import type { PressableOptions } from "@tutor/design-system/options"

/** Rows between hairlines. When there are none, show an `EmptyState` in its place. */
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

export interface DataListRow<Content> {
  readonly key: string
  readonly title: string
  readonly detail?: string
  /** Makes the whole row a link. */
  readonly href?: string
  /**
   * What ends the row: a level, when it's due. They line up from row to row, and
   * stack on a phone. Only to read, since the row may be a link.
   */
  readonly ends?: ReadonlyArray<Content>
}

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
