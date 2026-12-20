import { NavLink, Notice, Row, Span, stack } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Nav } from "../nav/nav.web.ts"
import {
  type AppShellOptions,
  MAIN_ID,
  OFFLINE_DETAIL,
  OFFLINE_WORDS,
  shellParts,
  SKIP_WORDS
} from "./app-shell.logic.ts"

/** What the shell holds: the page, and what sits beside the nav. */
export interface AppShellSlots<M> {
  readonly main: View.Content<M, never>
  /** Whether the page is live: usually `LiveStatus`. */
  readonly status?: View.Content<M, never>
  /** Who is signed in: usually `AccountMenu`. */
  readonly account?: View.Content<M, never>
}

/**
 * The page in its frame. On a wide window the nav runs down the side, with the account and status under it; on a
 * phone it's a tab bar at the foot. A session hides all of it.
 */
export const AppShell = <M>(h: Html.H<M>, o: AppShellOptions<M>, slots: AppShellSlots<M>) => {
  const parts = shellParts(o)
  const tabs = parts.orientation === "tabBar"
  const nav = parts.nav && Nav(h, { ...o.nav, orientation: parts.orientation })
  return h.div
    .class("c-shell")
    .attrs({ "data-layout": o.layout, "data-signed-out": parts.signIn === undefined ? undefined : "" })
    .children(
      parts.skip && NavLink(h, { label: SKIP_WORDS, href: `#${MAIN_ID}` }).class("c-shell-skip"),
      parts.nav &&
        !tabs &&
        stack(h.header.class("c-shell-side"), { gap: 6 }).children(nav, slots.account, parts.status && slots.status),
      (parts.signIn !== undefined || (tabs && parts.status)) &&
        Row(h, { gap: 3, justify: "between", wrap: true })
          .class("c-shell-top")
          .children(
            parts.signIn === undefined ? slots.status : Span(h, { role: "label" }).children("Socratic tutor"),
            parts.signIn === undefined ? slots.account : NavLink(h, { ...parts.signIn, emphasis: "plain" })
          ),
      stack(h.main.class("c-shell-main"), { gap: 6 })
        .attrs({ id: MAIN_ID, tabindex: "-1" })
        .children(parts.offline && Notice(h, { text: OFFLINE_WORDS, detail: OFFLINE_DETAIL }), slots.main),
      parts.nav && tabs && h.footer.class("c-shell-bar").children(nav)
    )
}
