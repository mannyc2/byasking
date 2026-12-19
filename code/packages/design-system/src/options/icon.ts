/**
 * The icons, all of them. Each has a drawing per surface: a path on a
 * 24-unit grid for the web, and the SF Symbol iOS draws. An icon never
 * stands in for a word the learner needs, so the set stays small.
 */
import type { TypeRole } from "../tokens.ts"
import type { Tone } from "./text.ts"

export const icons = {
  check: { path: "M5 12.5l4.5 4.5L19 7.5", symbol: "checkmark" },
  close: { path: "M6 6l12 12M18 6L6 18", symbol: "xmark" },
  back: { path: "M14.5 5.5L8 12l6.5 6.5", symbol: "chevron.backward" },
  forward: { path: "M9.5 5.5L16 12l-6.5 6.5", symbol: "chevron.forward" },
  down: { path: "M5.5 9.5L12 16l6.5-6.5", symbol: "chevron.down" },
  more: {
    path: "M6 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0zM20 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0z",
    symbol: "ellipsis"
  },
  plus: { path: "M12 5v14M5 12h14", symbol: "plus" },
  play: { path: "M8 5.5v13L18.5 12z", symbol: "play" },
  pause: { path: "M9 6v12M15 6v12", symbol: "pause" },
  replay: { path: "M3.5 4.5v5h5M4.6 15a8 8 0 1 0 1.8-8.4L3.5 9.5", symbol: "arrow.counterclockwise" },
  lock: { path: "M7.5 11V8a4.5 4.5 0 0 1 9 0v3M5.5 11h13v9h-13z", symbol: "lock" },
  notice: {
    path: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5v5.5M12 16.2v.3",
    symbol: "exclamationmark.circle"
  },
  copy: { path: "M9 9h11v11H9zM15 9V4H4v11h5", symbol: "square.on.square" },
  search: { path: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2l4.3 4.3", symbol: "magnifyingglass" },
  settings: {
    path: "M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",
    symbol: "slider.horizontal.3"
  },
  open: { path: "M8 16l9-9M9.5 7H17v7.5", symbol: "arrow.up.forward" }
} as const satisfies Record<string, { readonly path: string; readonly symbol: string }>

export type IconName = keyof typeof icons

export interface IconOptions {
  readonly name: IconName
  /** What it means, when no words beside it say so. Without one, screen readers skip it. */
  readonly label?: string
  /** The text it sits beside, which sets its size. Body when not given. */
  readonly role?: TypeRole
  readonly tone?: Tone
}

/** An icon's width and height in px: a little larger than the text beside it, so the two look the same size. */
export const iconSizeRatio = 1.2
