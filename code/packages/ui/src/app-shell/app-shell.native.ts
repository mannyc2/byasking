import type { Native } from "@effect/ui-native"
import { NavLink, Notice, Row, Span, Stack } from "@tutor/design-system/native"
import { color } from "@tutor/design-system/native/theme"
import { space } from "@tutor/design-system/tokens"
import { Nav } from "../nav/nav.native.ts"
import { type AppShellOptions, BRAND, OFFLINE_DETAIL, OFFLINE_WORDS, shellParts } from "./app-shell.logic.ts"

/** What the shell holds: the page, and what sits beside the nav. */
export interface AppShellSlots<M, R = never> {
  readonly main: Native.NoTextInput<M, R>
  /** Whether the page is live: usually `LiveStatus`. */
  readonly status?: Native.NoTextInput<M, R>
  /** Who is signed in: usually `AccountMenu`. */
  readonly account?: Native.NoTextInput<M, R>
}

/**
 * The page in its frame. A phone has the tab bar at the foot, which the system's own safe area keeps clear of the
 * home bar; an iPad has the nav down the side. A session hides all of it. iOS has no skip link: VoiceOver moves by
 * headings.
 */
export const AppShell = <M, R = never>(h: Native.Tags<M>, o: AppShellOptions<M>, slots: AppShellSlots<M, R>) => {
  const parts = shellParts(o)
  const tabs = parts.orientation === "tabBar"
  const nav = parts.nav && Nav(h, { ...o.nav, orientation: parts.orientation })
  const main = Stack(h, { gap: 6 })
    .style({ flexGrow: 1, flexShrink: 1, padding: o.layout === "session" ? 0 : space[4] })
    .children(parts.offline && Notice(h, { text: OFFLINE_WORDS, detail: OFFLINE_DETAIL }), slots.main)
  const top =
    (parts.signIn !== undefined || (tabs && parts.status)) &&
    Row(h, { gap: 3, justify: "between", wrap: true })
      .style({
        paddingHorizontal: space[4],
        paddingVertical: space[2],
        borderBottomWidth: 1,
        borderBottomColor: color.line
      })
      .children(
        parts.signIn === undefined ? slots.status : Span(h, { role: "label" }).children(BRAND),
        parts.signIn === undefined ? slots.account : NavLink(h, { ...parts.signIn, emphasis: "primary", size: "small" })
      )
  if (parts.nav && !tabs) {
    return Row(h, { align: "start" })
      .style({ flexGrow: 1 })
      .children(
        Stack(h, { gap: 6 })
          .style({ width: 264, padding: space[4], borderRightWidth: 1, borderRightColor: color.line })
          .children(
            Span(h, { role: "label" }).style({ paddingHorizontal: space[3] }).children(BRAND),
            nav,
            o.courses !== undefined && o.courses.items.length > 0 && Nav(h, { ...o.courses, quiet: true }),
            parts.status && slots.status,
            slots.account
          ),
        main
      )
  }
  return Stack(h)
    .style({ flexGrow: 1, backgroundColor: color.ground })
    .children(
      top,
      main,
      tabs &&
        h.view
          .style({
            paddingHorizontal: space[2],
            borderTopWidth: 1,
            borderTopColor: color.line,
            backgroundColor: color.surface
          })
          .children(nav)
    )
}
