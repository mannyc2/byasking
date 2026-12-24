/** The beats so far, each a short bar in a strip. Pressing one shows that beat on the stage again. */
export interface StepDotsOptions<M> {
  /** What the steps are of: "Steps of this scene". */
  readonly label: string
  readonly count: number
  /** The one on the stage, from 0. */
  readonly current: number
  /** What each step is called, which a screen reader hears after its number: "The doubled square". */
  readonly names?: ReadonlyArray<string> | undefined
  readonly onStep: (index: number) => M
}

export interface StepDot {
  readonly label: string
  readonly state: "past" | "current" | "later"
}

export const stepDots = ({ count, current, names }: Pick<StepDotsOptions<unknown>, "count" | "current" | "names">) =>
  Array.from({ length: count }, (_, i): StepDot => {
    const name = names?.[i]
    return {
      label: name === undefined ? `Step ${i + 1} of ${count}` : `Step ${i + 1} of ${count}: ${name}`,
      state: i < current ? "past" : i === current ? "current" : "later"
    }
  })
