import type { IconName, MenuOptions } from "@tutor/design-system/options"

const actionWords = {
  why: "Why the tutor thinks this",
  "not-meant": "Not what I meant",
  edit: "Edit",
  passage: "Open the passage",
  remove: "Remove"
} as const

export type ItemAction = keyof typeof actionWords

const actionIcons = {
  why: "eye",
  "not-meant": "close",
  edit: "studio",
  passage: "courses",
  remove: "trash"
} as const satisfies Record<ItemAction, IconName>

/** What can be done to a thing depends on who put it there. */
const actionsFor = {
  tutor: ["why", "not-meant", "remove"],
  learner: ["edit", "remove"],
  source: ["passage"]
} as const satisfies Record<string, ReadonlyArray<ItemAction>>

/** Whether the menu is open, which the page keeps, and what it sends. */
export interface ItemMenuControls<M> {
  readonly open: boolean
  readonly onToggle: (open: boolean) => M
  /** The menu is done once something is picked, so close it too. */
  readonly onPick: (action: ItemAction) => M
}

/** One thing on the page, with its menu. "Why" is an action here and never a label on the thing itself. */
export interface ItemMenuOptions<M> extends ItemMenuControls<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** The thing in a few words, for the menu's name: "Half knowing". */
  readonly name: string
  /** Who put it there. */
  readonly made: keyof typeof actionsFor
}

export const itemMenu = <M>(o: ItemMenuOptions<M>): MenuOptions<M, ItemAction> => ({
  key: o.key,
  label: `Actions for ${o.name}`,
  open: o.open,
  items: actionsFor[o.made].map((value) => ({ value, label: actionWords[value], icon: actionIcons[value] })),
  trigger: { icon: "more", emphasis: "bare" },
  onToggle: o.onToggle,
  onPick: o.onPick
})
