/** Work that happens in order and takes a while: reading in a source, connecting an agent. */
export type StepState = "done" | "current" | "later" | "failed"

export interface Step<M> {
  readonly label: string
  readonly state: StepState
  /** What is happening, or what went wrong, in words. */
  readonly detail?: string
  /** Shows "Try again" on a step that failed. */
  readonly onRetry?: M
}

export interface StepListOptions<M> {
  /** What the steps add up to: "Reading in Meno". */
  readonly label: string
  readonly steps: ReadonlyArray<Step<M>>
}

/** What a step's state is called. Its colour and mark show it too, but words are what screen readers get. */
export const stepWords = {
  done: "Done",
  current: "Now",
  later: "Not started",
  failed: "Failed"
} as const satisfies Record<StepState, string>
