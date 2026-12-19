/**
 * What just happened, and the way back: two lines at most, on the inverse
 * surface (decision 17). One shows at a time.
 */
export interface ToastContent<M> {
  /** Which change it's about. A new id takes the place of the one before it and gets its own time. */
  readonly id: string
  /** What happened: "Removed from your courses". */
  readonly text: string
  /** What it happened to: "Meno, Part 1". */
  readonly detail?: string
  readonly onUndo?: M
  /** Something is gone from view, so it stays longer. */
  readonly removal?: boolean
}

export interface ToastOptions<M> {
  /** Null while there's nothing to say. Draw `Toast` either way, so it's there to be announced. */
  readonly toast: ToastContent<M> | null
  /** The height of a bar at the foot of the screen, which the toast stays above. */
  readonly above?: number
  /** Its time ran out, or the learner closed it. */
  readonly onClose: M
}

/** How long a toast stays, in milliseconds. */
export const toastTime = (toast: Pick<ToastContent<unknown>, "removal">): number =>
  toast.removal === true ? 10_000 : 6_000
