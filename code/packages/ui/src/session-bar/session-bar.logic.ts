import type { NavLinkOptions, PressableOptions } from "@tutor/design-system/options"
import type { PageLink } from "../page/page.logic.ts"
import type { SteerMenuOptions } from "../steer-menu/steer-menu.logic.ts"
import type { StepDotsOptions } from "../step-dots/step-dots.logic.ts"
import type { TeacherMenuOptions } from "../teacher-menu/teacher-menu.logic.ts"

/** The session's one line of controls: the way out, what it's about, how far along it is, who teaches, and the rest. */
export interface SessionBarOptions<M> {
  /** What's on the stage: "Meno's paradox". */
  readonly title: string
  /** The course it's part of, which goes under the title with its cover beside it. */
  readonly course?: string | undefined
  /** The way out, back to the course. The session goes on without the page. iOS leaves it to its navigation bar. */
  readonly exit?: PageLink | undefined
  /** The beats so far, as a strip. */
  readonly steps?: StepDotsOptions<M> | undefined
  /** Who teaches, where there's a choice. */
  readonly teacher?: TeacherMenuOptions<M> | undefined
  /** Left out where the tutor can't be steered, as in a final check. */
  readonly steer?: SteerMenuOptions<M> | undefined
  readonly onEnd?: M | undefined
  /** The session's own page, from a small frame inside a chat. */
  readonly fullscreenHref?: string | undefined
  /** The panel beside the stage, on a wide window. Only the web has one; a phone has no room for it. */
  readonly panel?: { readonly open: boolean; readonly onToggle: (open: boolean) => M } | undefined
}

export const exitLink = ({ href, label }: PageLink): NavLinkOptions => ({
  label,
  href,
  icon: "close",
  iconOnly: true,
  emphasis: "bare",
  size: "small"
})

export const panelButton = <M>({
  onToggle,
  open
}: NonNullable<SessionBarOptions<M>["panel"]>): PressableOptions<M> => ({
  label: "Panel",
  icon: "panel",
  iconOnly: true,
  emphasis: open ? "soft" : "bare",
  size: "small",
  pressed: open,
  onPress: onToggle(!open)
})

export const endButton = <M>(onPress: M): PressableOptions<M> => ({
  label: "End session",
  emphasis: "plain",
  size: "small",
  onPress
})

export const fullscreenLink = (href: string): NavLinkOptions => ({
  label: "Open fullscreen",
  href
})
