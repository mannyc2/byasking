/** What's in something, or what something can do: a line each, led by an icon. */
import type { IconName } from "@tutor/design-system/options"

export interface CheckListOptions {
  readonly items: ReadonlyArray<string>
  /** What leads each line, in the same order. A check when left out, since most lists say what's included. */
  readonly icons?: ReadonlyArray<IconName>
}

export interface CheckListLine {
  readonly words: string
  readonly icon: IconName
}

export const checkListLines = ({ icons, items }: CheckListOptions): ReadonlyArray<CheckListLine> =>
  items.map((words, i) => ({ words, icon: icons?.[i] ?? "check" }))
