import { NavLink, Notice, Row, stack } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { BrandMark } from "../brand-mark/brand-mark.web.ts"
import { Nav } from "../nav/nav.web.ts"
import {
  type AppShellOptions,
  BRAND,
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

const Brand = <M>(h: Html.H<M>) => h.div.class("c-shell-brand").children(BrandMark(h), BRAND)

/**
 * The page in its frame. On a wide window the places to go run down the side, over the learner's courses and with the
 * account at the foot; on a phone they're a tab bar. A session hides all of it.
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
        h.header
          .class("c-shell-side")
          .children(
            Brand(h),
            h.div
              .class("c-shell-places")
              .children(
                nav,
                o.courses !== undefined && o.courses.items.length > 0 && Nav(h, { ...o.courses, quiet: true })
              ),
            parts.status && slots.status,
            slots.account
          ),
      (parts.signIn !== undefined || (tabs && parts.status)) &&
        Row(h, { gap: 3, justify: "between" })
          .class("c-shell-top")
          .children(
            Brand(h),
            Row(h, { gap: 3 }).children(
              parts.signIn === undefined && slots.status,
              parts.signIn === undefined
                ? slots.account
                : NavLink(h, { ...parts.signIn, emphasis: "primary", size: "small" })
            )
          ),
      stack(h.main.class("c-shell-main"), { gap: 6 })
        .attrs({ id: MAIN_ID, tabindex: "-1" })
        .children(parts.offline && Notice(h, { text: OFFLINE_WORDS, detail: OFFLINE_DETAIL }), slots.main),
      parts.nav && tabs && h.footer.class("c-shell-bar").children(nav)
    )
}
