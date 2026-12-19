/** The beats of a scene as dots on a line. Pressing one shows that beat on the stage again. */
export interface StepDotsOptions<M> {
  /** What the steps are of: "Steps of this scene". */
  readonly label: string
  readonly count: number
  /** The one on the stage, from 0. */
  readonly current: number
  readonly onStep: (index: number) => M
}

export interface StepDot {
  readonly label: string
  readonly state: "past" | "current" | "later"
}

export const stepDots = ({ count, current }: Pick<StepDotsOptions<unknown>, "count" | "current">) =>
  Array.from({ length: count }, (_, i): StepDot => ({
    label: `Step ${i + 1} of ${count}`,
    state: i < current ? "past" : i === current ? "current" : "later"
  }))
