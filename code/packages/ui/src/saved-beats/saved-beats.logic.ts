import type { MenuOptions, PressableOptions } from "@tutor/design-system/options"
import { timeWords } from "@tutor/design-system/options"
import type { DateTime } from "effect"
import { type ItemAction, itemMenu, type ItemMenuOptions } from "../item-menu/item-menu.logic.ts"
import type { MetaItem } from "../meta/meta.logic.ts"

/** A beat the learner kept from the stage. */
export interface SavedBeat<M, Content> {
  readonly key: string
  /** What it's called: the first words of its caption, until the learner changes them. */
  readonly title: string
  readonly skill: string
  readonly savedAt: DateTime.DateTime
  /** Kept before the rest. */
  readonly pinned: boolean
  /** Its scene's parts, drawn small. */
  readonly preview: Content
  /** The beat on the stage. */
  readonly href: string
  readonly onPin: M
  /** `edit` is for its title, and `remove` can be undone. */
  readonly menu: Pick<ItemMenuOptions<M>, "open" | "onToggle" | "onPick">
}

export interface SavedBeatsOptions<M, Content> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly layout: "grid" | "list"
  /** The learner's time now, in their zone. */
  readonly now: DateTime.Zoned
  readonly loading?: boolean
  readonly beats: ReadonlyArray<SavedBeat<M, Content>>
}

/** Pinned ones first, and otherwise in the order given. */
export const inOrder = <Beat extends { readonly pinned: boolean }>(beats: ReadonlyArray<Beat>): ReadonlyArray<Beat> => [
  ...beats.filter(({ pinned }) => pinned),
  ...beats.filter(({ pinned }) => !pinned)
]

export const beatMeta = (
  { savedAt, skill }: Pick<SavedBeat<never, never>, "skill" | "savedAt">,
  now: DateTime.Zoned
): ReadonlyArray<MetaItem> => [
  { label: "On", words: skill, icon: "target" },
  { label: "Saved", words: timeWords({ at: savedAt, now, form: "day" }), icon: "clock" }
]

/** The name stays the same either way, and `pressed` says whether it's on. */
export const pinButton = <M>({
  onPin,
  pinned,
  title
}: Pick<SavedBeat<M, unknown>, "onPin" | "pinned" | "title">): PressableOptions<M> => ({
  label: `Pin ${title}`,
  icon: "pin",
  iconOnly: true,
  emphasis: pinned ? "soft" : "bare",
  size: "small",
  pressed: pinned,
  onPress: onPin
})

export const beatMenu = <M>(list: string, { key, menu, title }: SavedBeat<M, unknown>): MenuOptions<M, ItemAction> =>
  itemMenu({ key: `${list}:${key}:menu`, name: title, made: "learner", ...menu })

export const noBeats = { title: "No saved beats yet", body: "Beats you save from the stage appear here." } as const
