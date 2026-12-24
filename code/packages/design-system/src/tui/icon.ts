import type { OpenTui } from "@effect/ui-opentui"
import type { IconName, IconOptions } from "../options/icon.ts"
import { attribute, color } from "./theme.ts"

/** One cell each, in characters nearly every terminal font has. */
export const iconGlyph = {
  check: "✓",
  close: "✕",
  back: "‹",
  forward: "›",
  down: "⌄",
  more: "⋯",
  plus: "+",
  play: "▶",
  pause: "‖",
  stop: "■",
  replay: "↺",
  lock: "⊘",
  notice: "!",
  copy: "⧉",
  search: "⌕",
  settings: "≡",
  open: "↗",
  arrow: "→",
  send: "↑",
  today: "☼",
  courses: "▤",
  studio: "✎",
  history: "↶",
  clock: "◷",
  map: "⚯",
  list: "☰",
  panel: "◨",
  target: "◎",
  chart: "◺",
  rise: "↗",
  user: "☻",
  link: "∞",
  share: "⇪",
  bell: "♪",
  eye: "◉",
  quote: "❝",
  note: "▧",
  key: "⚿",
  keyboard: "⌨",
  download: "⤓",
  mail: "✉",
  moon: "☾",
  device: "▭",
  trash: "⌫",
  card: "▬",
  globe: "◍",
  pin: "⌖",
  steer: "⚑"
} as const satisfies Record<IconName, string>

const tones = { default: color.text, quiet: color.textQuiet, muted: color.textMuted } as const

/** An icon beside the words that say what it means. */
export const Icon = <M>(h: OpenTui.Tags<M>, o: IconOptions) =>
  h.text
    .style({ fg: tones[o.tone ?? "default"], attributes: attribute.bold, wrapMode: "none", flexShrink: 0 })
    .children(iconGlyph[o.name])
