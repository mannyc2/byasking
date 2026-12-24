/** The places a signed-in learner moves between, and how many things wait in each. */
import type { IconName } from "@tutor/design-system/options"

/** Down the side of a wide window, along the top, or as the tab bar at the foot of a phone. */
export type NavOrientation = "vertical" | "horizontal" | "tabBar"

/** Where an item goes: a page by its typed route, or something the page does. */
export type NavTarget<M> = { readonly href: string } | { readonly onPress: M }

export type NavItem<M> = NavTarget<M> & {
  /** Stable, and unique in the nav. */
  readonly key: string
  readonly label: string
  readonly icon?: IconName
  /** For a course, its title, which picks the cover drawn in place of an icon. */
  readonly emblem?: string
  /** The page the learner is on. */
  readonly current?: boolean
  /** How many things wait there, such as reviews due. It has its own place beside the label, never inside it. */
  readonly count?: number
  /** What the count is of, for screen readers: "due". */
  readonly counted?: string
}

export interface NavOptions<M> {
  /** What it's the nav of, for screen readers: "Main". */
  readonly label: string
  /** A heading over the items, where a nav has more than one group. */
  readonly title?: string
  /** Its counts are only worth knowing, so they don't take the action's colour. */
  readonly quiet?: boolean
  readonly orientation?: NavOrientation
  readonly items: ReadonlyArray<NavItem<M>>
}

/** The count to draw. Nothing waiting draws nothing, so a zero never asks for a look. */
export const shownCount = (item: Pick<NavItem<unknown>, "count">): number | undefined =>
  item.count === undefined || item.count <= 0 ? undefined : item.count

const MOST = 99

/** The count as it fits beside a label: past 99 it says "99+", and screen readers still hear the number. */
export const countText = (count: number): string => (count > MOST ? `${MOST}+` : String(count))

/** What screen readers hear after the label: "4 due". */
export const countWords = (item: Pick<NavItem<unknown>, "count" | "counted">): string | undefined => {
  const count = shownCount(item)
  if (count === undefined) return undefined
  return item.counted === undefined ? String(count) : `${count} ${item.counted}`
}

/** The item's whole name, as iOS reads it in one go: "Today, 4 due". */
export const navItemName = (item: Pick<NavItem<unknown>, "label" | "count" | "counted">): string => {
  const words = countWords(item)
  return words === undefined ? item.label : `${item.label}, ${words}`
}

export const isNavLink = <M>(item: NavTarget<M>): item is { readonly href: string } => "href" in item
