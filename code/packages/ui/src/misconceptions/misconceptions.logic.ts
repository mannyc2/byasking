/** Ideas that tripped the learner up in a skill, until they stop coming up. */
import type { Signal } from "@tutor/design-system/options"
import type { DateTime } from "effect"
import type { ItemAction, ItemMenuOptions } from "../item-menu/item-menu.logic.ts"
import type { WhyEvidence } from "../why-panel/why-panel.logic.ts"
import { asLabel } from "../words.logic.ts"

export interface Misconception {
  /** Stable, and unique in the list. */
  readonly key: string
  /** The idea, as the tutor put it: "Knowing is just having a true belief". */
  readonly text: string
  readonly status: "open" | "resolved"
  readonly lastSeen: DateTime.DateTime
  /** Where it came up: the learner's words, with where they're from. */
  readonly seen: ReadonlyArray<WhyEvidence>
}

export interface MisconceptionsOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** What it lists, for screen readers: "Misconceptions in Recollection". */
  readonly label: string
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  readonly items: ReadonlyArray<Misconception>
  readonly detailsOpen: string | null
  readonly onDetails: (item: string, open: boolean) => M
  readonly menuOpen: string | null
  readonly onMenu: (item: string, open: boolean) => M
  readonly onPick: (item: string, action: ItemAction) => M
}

/**
 * An open one is struck through: the idea is the one the material contradicts. Once cleared up, the idea is plain
 * and its status carries agree's double underline.
 */
export const misconceptionSignal = (
  status: Misconception["status"]
): { readonly text?: Signal; readonly status?: Signal } =>
  status === "open" ? { text: { state: "conflict" } } : { status: { state: "agree" } }

const statusWords = { open: "Still comes up", resolved: "Cleared up" } as const

export const misconceptionStatus = (status: Misconception["status"]): string => statusWords[status]

/** Above the list: "2 still come up, and 1 is cleared up." */
export const misconceptionsSummary = (items: ReadonlyArray<Pick<Misconception, "status">>): string => {
  const open = items.filter(({ status }) => status === "open").length
  const resolved = items.length - open
  const openWords = open === 1 ? "1 still comes up" : `${open} still come up`
  const resolvedWords = resolved === 1 ? "1 is cleared up" : `${resolved} are cleared up`
  if (resolved === 0) return `${asLabel(openWords)}.`
  if (open === 0) return `${asLabel(resolvedWords)}.`
  return `${asLabel(openWords)}, and ${resolvedWords}.`
}

/** The tutor noticed it, so its menu has why, not what I meant, and remove. */
export const misconceptionMenu = <M>(o: MisconceptionsOptions<M>, item: Misconception): ItemMenuOptions<M> => ({
  key: `${o.key}:${item.key}`,
  name: item.text,
  made: "tutor",
  open: o.menuOpen === item.key,
  onToggle: (open) => o.onMenu(item.key, open),
  onPick: (action) => o.onPick(item.key, action)
})

export const MISCONCEPTIONS_EMPTY = {
  title: "Nothing has tripped you up",
  body: "When the tutor notices an idea that gets in the way, it shows here until it's cleared up."
} as const

export const SEEN_LABEL = "Where it came up"
