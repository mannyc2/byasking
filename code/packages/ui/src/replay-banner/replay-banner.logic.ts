import type { BandOptions } from "@tutor/design-system/options"

/** Says that the stage shows an earlier beat, and goes back to the one the lesson is at. */
export interface ReplayBannerOptions<M> {
  /** The beat on the stage, from 0. */
  readonly current: number
  readonly count: number
  readonly onReturn: M
}

export const replayBanner = <M>({ count, current, onReturn }: ReplayBannerOptions<M>): BandOptions<M> => ({
  text: `Viewing beat ${current + 1} of ${count}`,
  action: { label: "Return to now", emphasis: "bare", onPress: onReturn }
})
