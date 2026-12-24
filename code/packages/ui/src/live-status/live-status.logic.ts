import type { PressableOptions } from "@tutor/design-system/options"

/** Whether the page is following what happens elsewhere, such as an agent grading a check. */
export type LiveState = "connecting" | "live" | "offline"

export interface LiveStatusOptions<M> {
  readonly state: LiveState
  /** Only offline. Left out, the page tries again by itself. */
  readonly onRetry?: M
  readonly retrying?: boolean
}

const shown: Record<LiveState, string> = { connecting: "Connecting", live: "Live", offline: "Offline" }

const said: Record<LiveState, string> = {
  connecting: "Connecting to the tutor",
  live: "Live. Changes show as they happen.",
  offline: "Offline. Changes show once you're back."
}

/** The word it shows. */
export const liveWords = (state: LiveState): string => shown[state]

/** What screen readers hear when it changes. The words are on the page from the start, so only a change is read. */
export const liveAnnouncement = (state: LiveState): string => said[state]

/** "Try again" is a plain button, since the page around it may already have its one primary. */
export const liveRetry = <M>({
  onRetry,
  retrying = false,
  state
}: LiveStatusOptions<M>): PressableOptions<M> | undefined =>
  state !== "offline" || onRetry === undefined
    ? undefined
    : {
        label: retrying ? "Trying again" : "Try again",
        size: "small",
        emphasis: "soft",
        disabled: retrying,
        onPress: onRetry
      }
