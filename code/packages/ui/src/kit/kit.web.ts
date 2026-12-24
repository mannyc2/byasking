import * as Primitives from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { bind, type Look, type ScreenKit, type ScreenLinkKit, type ScreenLinks } from "./kit.ts"
import * as Parts from "./parts.web.ts"

const { decorator, NavLink, Pressable, Row, ScreenReaderOnly, Skeleton, stack, Text } = Primitives

const dressed = decorator<Look>((part, { attrs = {}, web } = {}) => part.class(web).attrs(attrs))

/** The kit in a browser. */
export const webKit = <M>(h: Html.H<M>): ScreenLinkKit<M> =>
  bind<Html.H<M>, ScreenKit<M>, ScreenLinks<M>, M, never>("web", h, {
    ...Primitives,
    ...Parts,
    // SAFETY: every part of this kit is one of `h`'s elements.
    look: (_, part, look) => dressed(part as Html.VoidElement<M>, look),
    named: (_, part, role, label) => part.attr("role", role).attr("aria-label", label),
    described: (_, part, words) => part.attr("aria-description", words),
    loadingIn: (h, root, { height, label }) =>
      root.attr("role", "status").children(ScreenReaderOnly(h).children(`Loading ${label}`), Skeleton(h, { height })),
    hidden: (_, part) => part.attr("aria-hidden", "true"),
    Block: (h, look) => dressed(h.div, look),
    Region: (h, { gap, label }) => stack(h.section, { gap }).attr("aria-label", label),
    Loading: (h, o) => h.div.attr("role", "status").children(ScreenReaderOnly(h).children("Loading"), Skeleton(h, o)),
    MainButton: (h, o) => Pressable(h, o).class("c-auth-submit"),
    Pair: (h, no, yes) => h.div.class("c-auth-pair").children(Pressable(h, no), Pressable(h, yes)),
    Quote: (h, { from, kind, words }) =>
      stack(h.figure.class(kind), { gap: 1 }).children(
        h.blockquote.children(Text(h, { role: "reading" }).children(words)),
        h.figcaption.children(Text(h, { role: "small", tone: "muted" }).children(from))
      ),
    Rows: (h, { kind, label }, rows) =>
      h.ul
        .class("c-panel c-rows", kind)
        .attr("aria-label", label)
        .children(rows.map(({ content, key, look }) => dressed(h.li, look).key(key).children(content))),
    Fit: (h, content) => Row(h).children(content),
    Wrap: (h, web, content) => h.div.class(web).children(content),
    MainLink: (h, o) => NavLink(h, o).class("c-auth-submit")
  })

/** A view as the web's component. */
export const onWeb =
  <A extends ReadonlyArray<unknown>, M, D>(view: (ui: ScreenLinkKit<M>, ...rest: A) => D) =>
  (h: Html.H<M>, ...rest: A): D =>
    view(webKit(h), ...rest)
