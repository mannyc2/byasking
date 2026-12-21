import type { NavLinkOptions, PressableOptions } from "@tutor/design-system/options"
import type { CitationOptions } from "../citation/citation.logic.ts"
import type { SteerMenuOptions } from "../steer-menu/steer-menu.logic.ts"

/** The session's top line: what it's about, where that's from, and the ways to steer it or leave. */
export interface SessionBarOptions<M> {
  /** "Meno's paradox". */
  readonly title: string
  readonly source?: CitationOptions<M> | undefined
  /** Left out where the tutor can't be steered, as in a final check. */
  readonly steer?: SteerMenuOptions<M> | undefined
  readonly onEnd?: M | undefined
  /** The session's own page, from a small frame inside a chat. */
  readonly fullscreenHref?: string | undefined
  /** The panel beside the stage, on a wide window. Only the web has one; a phone has no room for it. */
  readonly panel?: { readonly open: boolean; readonly onToggle: (open: boolean) => M } | undefined
}

export const panelButton = <M>({
  onToggle,
  open
}: NonNullable<SessionBarOptions<M>["panel"]>): PressableOptions<M> => ({
  label: "Panel",
  emphasis: "bare",
  size: "small",
  pressed: open,
  onPress: onToggle(!open)
})

export const endButton = <M>(onPress: M): PressableOptions<M> => ({
  label: "End session",
  emphasis: "bare",
  size: "small",
  onPress
})

export const fullscreenLink = (href: string): NavLinkOptions => ({ label: "Open fullscreen", href })
