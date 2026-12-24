import type { IconName } from "./icon.ts"

export interface Tab<V extends string> {
  readonly value: V
  readonly label: string
  readonly icon?: IconName
  /** How many things are in it, beside its name. Leave it out for none: a zero says nothing. */
  readonly count?: number | undefined
}

/** Switches between a few views that share a place. The page owns which one, so a link can open any. */
export interface TabsOptions<M, V extends string> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** What the tabs are of, for screen readers: "Course". */
  readonly label: string
  readonly value: V
  readonly tabs: ReadonlyArray<Tab<V>>
  /** A list down the side on the web, for settings. iOS gives those a screen each. */
  readonly vertical?: boolean
  readonly onPick: (value: V) => M
}
