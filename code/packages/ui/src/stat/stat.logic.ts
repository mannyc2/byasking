/** A number worth reading from across the room, and what it counts. */
export interface StatOptions {
  /** "12", "3 of 5", "Tomorrow". */
  readonly value: string
  /** What it is, under it: "reviews due". */
  readonly label: string
}

/** What a screen reader hears in one go: "12 reviews due". */
export const statWords = ({ label, value }: StatOptions): string => `${value} ${label}`
