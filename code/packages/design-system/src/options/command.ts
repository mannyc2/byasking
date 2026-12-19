/** A command to run somewhere else, with a button that copies it. Long ones scroll sideways and never wrap. */
export interface CommandOptions<M> {
  /** What it does: "Add the tutor to Claude Code". Screen readers hear it first. */
  readonly label: string
  readonly command: string
  /** True for a moment after a copy, so the button can say so. */
  readonly copied: boolean
  readonly onCopy: M
}

export const copyLabel = (copied: boolean): string => (copied ? "Copied" : "Copy")
