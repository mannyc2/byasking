/** Shows more in place. The page owns `open`, so a link can open one. */
export interface DisclosureOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** What's inside, not what pressing does: "Where this came from". */
  readonly label: string
  readonly open: boolean
  readonly onToggle: (open: boolean) => M
}
