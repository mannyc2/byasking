/** The landing page's bar and its first screen: what the tutor is, the ways in, and a stage to press at once. */
import { Heading, NavLink, Pressable, Row, Span, Stack, Text } from "@tutor/design-system/web"
import { BrandMark } from "@tutor/ui/web"
import type { Html } from "effect/ui/html"
import { Glyph, type GlyphName } from "./glyphs.ts"
import { HeroStage } from "./heroStage.ts"

export interface MastheadOptions {
  readonly signedIn: boolean
  /** Sign-in, by way of the store the visitor picked. */
  readonly signInHref: string
  readonly todayHref: string
}

/** The page's sections, by their ids. */
const SECTIONS: ReadonlyArray<{ readonly href: string; readonly label: string }> = [
  { href: "#try", label: "Try it" },
  { href: "#connect", label: "Ways to learn" },
  { href: "#trust", label: "Your data" },
  { href: "#pricing", label: "Pricing" }
]

/** The bar that stays at the top: the mark and the name, the page's sections, and the one way into the app. */
export const Masthead = <M>(h: Html.H<M>, o: MastheadOptions) =>
  h.header.class("l-bar").children(
    h.div.class("l-bar-inner").children(
      h.a
        .class("l-brand")
        .attr("href", "#main")
        .children(BrandMark(h), Span(h, { role: "label" }).class("l-brand-name").children("Socratic tutor")),
      h.nav
        .class("l-sections")
        .attr("aria-label", "On this page")
        .children(
          h.ul.children(
            SECTIONS.map(({ href, label }) =>
              h.li.key(href).children(h.a.class("l-section-link").attr("href", href).children(label))
            )
          )
        ),
      o.signedIn
        ? NavLink(h, { label: "Go to today's reviews", href: o.todayHref, emphasis: "plain" })
        : NavLink(h, { label: "Sign in", href: o.signInHref, emphasis: "plain" }).attr("rel", "external")
    )
  )

/** What the tutor does that a chat box doesn't, each in a slot of its own. */
const CAPABILITIES: ReadonlyArray<{ readonly glyph: GlyphName; readonly name: string; readonly detail: string }> = [
  { glyph: "stage", name: "Pictures to answer on", detail: "Not a wall of text" },
  { glyph: "diagram", name: "Diagrams that explain", detail: "Words tied to shapes" },
  { glyph: "morph", name: "Code, a step at a time", detail: "See what each line changes" },
  { glyph: "recall", name: "Reviews that stick", detail: "Just before you'd forget" }
]

export interface HeroOptions<M> {
  readonly signedIn: boolean
  readonly signInHref: string
  readonly onTry: M
  readonly onConnect: M
}

export const Hero = <M>(h: Html.H<M>, o: HeroOptions<M>) =>
  h.div.class("l-hero").children(
    Stack(h, { gap: 6 })
      .class("l-hero-words")
      .children(
        Heading(h, 1).class("l-hero-title").children("Teaches by ", h.em.class("l-hero-em").children("asking.")),
        Text(h)
          .class("l-lede")
          .children(
            "It draws the idea, asks you a question, and waits for your answer. Then it brings each idea back just before ",
            "you'd forget it. Learn here in the browser, or with the Claude you already use."
          ),
        Row(h, { gap: 3, wrap: true, align: "center" })
          .class("l-ctas")
          .children(
            Pressable(h, { label: "Try a lesson here", emphasis: "primary", onPress: o.onTry }),
            !o.signedIn &&
              NavLink(h, { label: "Start free", href: o.signInHref, emphasis: "plain" }).attr("rel", "external"),
            Pressable(h, { label: "Connect Claude Code", emphasis: "bare", onPress: o.onConnect })
          ),
        h.ul
          .class("l-capabilities")
          .attr("aria-label", "What the tutor does")
          .children(
            CAPABILITIES.map(({ detail, glyph, name }) =>
              h.li
                .key(name)
                .class("l-capability")
                .children(
                  Glyph(h, glyph),
                  h.span
                    .class("l-capability-words")
                    .children(
                      Span(h, { role: "label" }).children(name),
                      Span(h, { role: "small", tone: "quiet" }).children(detail)
                    )
                )
            )
          )
      ),
    HeroStage(h, { key: "hero-stage" })
  )
