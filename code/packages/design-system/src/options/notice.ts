/** Things the learner should know that aren't about the lesson. Neither one blocks what they're doing. */
import type { Emphasis } from "./action.ts"

/** The one thing to do about it. */
export interface NoticeAction<M> {
  readonly label: string
  readonly onPress: M
  readonly emphasis?: Emphasis
}

/**
 * Words set apart in a page: a key shown only once, a redirect to check, a
 * grace period. It has a glyph and a hairline, and no fill, because every
 * fill already means something.
 */
export interface NoticeOptions<M> {
  readonly text: string
  readonly detail?: string
  readonly action?: NoticeAction<M> | undefined
}

/**
 * One line across the top of a session: a replay, a session open on another
 * device, a lost connection. The session never needs a modal for these.
 */
export interface BandOptions<M> {
  readonly text: string
  readonly action?: NoticeAction<M> | undefined
  readonly onClose?: M
}
