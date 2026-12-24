/**
 * The one container: a heading with what leads it and what acts on it, a body, and a foot. Every sheet, card and side
 * panel is this with something in it, so they share one edge, one corner and one rhythm.
 */
import type { HeadingLevel } from "@tutor/design-system/options"

/** `raised` stands on the page, `well` is set into it, and `tint` is the one that asks for a look. */
export type PanelTone = "raised" | "well" | "tint"

export interface PanelOptions {
  /** Its heading. Without one, give it a `label` unless what's inside already says what it is. */
  readonly title?: string | undefined
  readonly detail?: string | undefined
  /** Its name for screen readers, where it has no heading. */
  readonly label?: string | undefined
  readonly level?: HeadingLevel
  readonly tone?: PanelTone
  /** The body runs to the edges: a list, a table, a picture. */
  readonly flush?: boolean
}

/** What sits round the body, which may be left out: a heading and a button are a panel too. `lead` comes before the heading, and `actions` after it. */
export interface PanelSlots<Content> {
  readonly lead?: Content
  readonly actions?: Content
  readonly foot?: Content
}

export const hasHead = (o: PanelOptions, slots: PanelSlots<unknown>): boolean =>
  o.title !== undefined || o.detail !== undefined || slots.lead !== undefined || slots.actions !== undefined
