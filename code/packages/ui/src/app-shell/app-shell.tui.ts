import type { OpenTui } from "@effect/ui-opentui"
import { Box, color, Heading, MEASURE, NavLink, Notice, Row, Scroll, Stack } from "@tutor/design-system/tui"
import { KeyHints } from "../key-hints/key-hints.tui.ts"
import type { KeyHint } from "../key-hints/key-hints.logic.ts"
import { Nav } from "../nav/nav.tui.ts"
import { type AppShellOptions, OFFLINE_DETAIL, OFFLINE_WORDS, shellParts } from "./app-shell.logic.ts"

export interface TerminalShellOptions<M> extends AppShellOptions<M> {
  /** The app's name, at the start of the top line. */
  readonly name: string
  /** The keys that work on this screen, along the foot. */
  readonly keys: ReadonlyArray<KeyHint>
}

export interface TerminalShellSlots<C> {
  readonly main: C
  /** Whether it's up to date, at the end of the top line. */
  readonly status?: C
  /** What floats over the foot, such as a toast. */
  readonly foot?: C
}

/** The nav along the top, the screen under it, and the keys along the foot. A session hides the nav. */
export const AppShell = <M, R = never>(
  h: OpenTui.Tags<M>,
  o: TerminalShellOptions<M>,
  slots: TerminalShellSlots<OpenTui.NoTextInput<M, R>>
) => {
  const parts = shellParts(o)
  const session = o.layout === "session"
  return Stack(h)
    .style({ width: "100%", height: "100%", backgroundColor: color.ground })
    .children(
      !session &&
        Row(h, { gap: 6, justify: "between", align: "start" })
          .key("top")
          .style({ flexShrink: 0, paddingX: 2, border: ["bottom"], borderColor: color.line })
          .children(
            Row(h, { gap: 6, align: "start" })
              .style({ flexShrink: 1 })
              .children(
                Heading(h, 1, { nowrap: true }).children(o.name),
                parts.nav && Nav(h, { ...o.nav, orientation: "horizontal" }),
                parts.signIn !== undefined && NavLink(h, parts.signIn)
              ),
            parts.status && h.box.style({ flexShrink: 0 }).children(slots.status)
          ),
      parts.offline && Notice(h, { text: OFFLINE_WORDS, detail: OFFLINE_DETAIL }),
      Box(h).key("main").style({ flexDirection: "column", flexGrow: 1, flexShrink: 1 }).children(slots.main),
      slots.foot,
      o.keys.length > 0 &&
        h.box
          .key("keys")
          .style({ flexShrink: 0, paddingX: 2 })
          .children(KeyHints(h, { form: "inline", keys: o.keys }))
    )
}

/** A page is wider than a paragraph, so a list's ends stay near its words on a wide screen. */
export const PAGE_COLUMNS = MEASURE + 24

/** A screen that scrolls under the nav. Each has its own, so going back finds it where it was left. */
export const PageScroll = <M, R = never>(h: OpenTui.Tags<M>, content: OpenTui.NoTextInput<M, R>) =>
  Scroll(h, { label: "Page" }).children(
    Stack(h)
      .style({ paddingX: 2, paddingY: 1, width: "100%", maxWidth: PAGE_COLUMNS, alignSelf: "center" })
      .children(content)
  )
