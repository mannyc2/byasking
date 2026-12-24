/**
 * The icons, all of them. Each has a drawing per surface: a path on a
 * 24-unit grid for the web, and the SF Symbol iOS draws. One line weight,
 * round ends, no fills. An icon stands beside its word; the few that stand
 * alone (close, back, more) are ones everybody knows.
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
  stop: { path: "M7 7h10v10H7z", symbol: "stop" },
  replay: {
    path: "M3.5 4.5v5h5M4.6 15a8 8 0 1 0 1.8-8.4L3.5 9.5",
    symbol: "arrow.counterclockwise"
  },
  lock: {
    path: "M7.5 11V8a4.5 4.5 0 0 1 9 0v3M5.5 11h13v9h-13z",
    symbol: "lock"
  },
  notice: {
    path: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5v5.5M12 16.2v.3",
    symbol: "exclamationmark.circle"
  },
  copy: { path: "M9 9h11v11H9zM15 9V4H4v11h5", symbol: "square.on.square" },
  search: {
    path: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16.2 16.2l4.3 4.3",
    symbol: "magnifyingglass"
  },
  settings: {
    path: "M4 7h9M17 7h3M4 17h3M11 17h9M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",
    symbol: "slider.horizontal.3"
  },
  open: { path: "M8 16l9-9M9.5 7H17v7.5", symbol: "arrow.up.forward" },
  arrow: { path: "M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5", symbol: "arrow.right" },
  send: { path: "M12 19.5v-15M5.5 11L12 4.5l6.5 6.5", symbol: "arrow.up" },
  today: {
    path: "M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4",
    symbol: "sun.max"
  },
  courses: {
    path: "M12 6.8C10.2 5.3 7.6 4.6 4 4.6v13.2c3.6 0 6.2.7 8 2.2 1.8-1.5 4.4-2.2 8-2.2V4.6c-3.6 0-6.2.7-8 2.2zM12 6.8V20",
    symbol: "book"
  },
  studio: {
    path: "M4 20l1.2-4.6L16.4 4.2a1.9 1.9 0 0 1 2.7 0l.7.7a1.9 1.9 0 0 1 0 2.7L8.6 18.8zM14.3 6.3l3.4 3.4",
    symbol: "pencil"
  },
  history: {
    path: "M3.5 5v4.5H8M4.2 14.5a8.2 8.2 0 1 0 .9-6.9L3.5 9.5M12 7.8V12l3 2",
    symbol: "clock.arrow.circlepath"
  },
  clock: {
    path: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7v5l3.3 2",
    symbol: "clock"
  },
  map: {
    path: "M8.2 5.5a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 0 1 5.4 0zM21.2 12a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 0 1 5.4 0zM8.2 18.5a2.7 2.7 0 1 1-5.4 0 2.7 2.7 0 0 1 5.4 0zM8.1 6.4c4 .6 3.7 4.9 7.7 5.3M8.1 17.6c4-.6 3.7-4.9 7.7-5.3",
    symbol: "point.3.connected.trianglepath.dotted"
  },
  list: {
    path: "M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01",
    symbol: "list.bullet"
  },
  panel: {
    path: "M5.5 4.5h13a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2zM14.5 4.5v15",
    symbol: "sidebar.right"
  },
  target: {
    path: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z",
    symbol: "target"
  },
  chart: {
    path: "M4.5 4.5v15h15M8 11.5c2.5 4 6 5 11 5.2",
    symbol: "chart.xyaxis.line"
  },
  rise: {
    path: "M4 17.5l5.5-5.5 3.5 3.5 7-7M15 8.5h5v5",
    symbol: "chart.line.uptrend.xyaxis"
  },
  user: {
    path: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.7 3.7-5.5 7.5-5.5s6.7 1.8 7.5 5.5",
    symbol: "person"
  },
  link: {
    path: "M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
    symbol: "link"
  },
  share: {
    path: "M12 15V4M7.5 8L12 3.5 16.5 8M5 12.5v7h14v-7",
    symbol: "square.and.arrow.up"
  },
  bell: {
    path: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 21h4",
    symbol: "bell"
  },
  eye: {
    path: "M2.5 12C4.7 8 8 6 12 6s7.3 2 9.5 6c-2.2 4-5.5 6-9.5 6s-7.3-2-9.5-6zM12 14.8a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6z",
    symbol: "eye"
  },
  quote: { path: "M5 6.5h14M5 11h14M5 15.5h8", symbol: "text.quote" },
  note: {
    path: "M6 3.5h9l4 4v13H6zM14.5 3.5v4.5H19M9 12.5h7M9 16h5",
    symbol: "doc.text"
  },
  key: {
    path: "M12 15a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0zM10.7 11.8L19.5 3M16 6.5l3 3",
    symbol: "key"
  },
  keyboard: {
    path: "M4.5 6.5h15a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 16V8a1.5 1.5 0 0 1 1.5-1.5zM7 10.5h.01M11 10.5h.01M15 10.5h.01M8.5 14h7",
    symbol: "keyboard"
  },
  download: {
    path: "M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 19.5h14",
    symbol: "arrow.down.to.line"
  },
  mail: { path: "M4 5.5h16v13H4zM4.5 6.5l7.5 6.5 7.5-6.5", symbol: "envelope" },
  moon: { path: "M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7z", symbol: "moon" },
  device: { path: "M5.5 5h13v10.5h-13zM3 19h18", symbol: "laptopcomputer" },
  trash: { path: "M4.5 7h15M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5", symbol: "trash" },
  card: { path: "M3.5 6h17v12.5h-17zM3.5 10h17M7 14.8h4", symbol: "creditcard" },
  globe: {
    path: "M12 20.5a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM3.5 12h17M12 3.5c2.6 2.4 3.9 5.2 3.9 8.5s-1.3 6.1-3.9 8.5c-2.6-2.4-3.9-5.2-3.9-8.5s1.3-6.1 3.9-8.5z",
    symbol: "globe"
  },
  pin: { path: "M9 4h6M10 4l-.6 6-3 3.5h11.2l-3-3.5L14 4M12 13.5V20.5", symbol: "pin" },
  steer: { path: "M6.5 4v16M6.5 6h11l-2.5 3.5L17.5 13h-11", symbol: "flag" }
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
