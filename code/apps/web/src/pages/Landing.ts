/**
 * The public front door at /welcome: what the tutor is, a lesson to try with no account, the ways in to one learner's
 * store, and where that store lives. It draws its own page, with no nav, since a visitor has nowhere in the app to go
 * yet. Everything on it runs in the browser.
 */
import "../landing/landing.css"
import { CourseId } from "@tutor/domain"
import { Heading, NavLink, Stack, Text } from "@tutor/design-system/web"
import { BrandMark } from "@tutor/ui/web"
import { Effect, Schema } from "effect"
import { Command, Component, Head, UiSchema } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { ConnectShowcase } from "../landing/connectShowcase.ts"
import { Hero, Masthead } from "../landing/hero.ts"
import { Sandbox } from "../landing/sandbox.web.ts"
import { Surface } from "../landing/surfaces.logic.ts"
import { OPEN_SOURCE } from "../landing/trust.logic.ts"
import { TrustSection } from "../landing/trustSection.ts"
import { copyText } from "../services/clipboard.ts"
import { AppRoute, Jurisdiction, signInHref } from "../routes.ts"

const Message = UiSchema.TaggedEnum({
  PressedTry: {},
  PressedConnect: {},
  PickedSurface: { surface: Surface },
  PressedCopy: { text: Schema.String },
  Copied: { text: Schema.String },
  CopyFaded: {},
  ToggledOutline: { open: Schema.Boolean },
  PickedJurisdiction: { jurisdiction: Jurisdiction }
})

const LandingModel = Schema.Struct({
  surface: Surface,
  /** What was copied, for a moment after. */
  copied: Schema.NullOr(Schema.String),
  outlineOpen: Schema.Boolean,
  /** The site the page came from: the address agents are given. */
  origin: Schema.String,
  /** Where a visitor's new store is asked for, which every sign-in on the page carries. */
  jurisdiction: Jurisdiction
})

const TryRef = Html.ref("Landing.try", "section")
const ConnectRef = Html.ref("Landing.connect", "section")

/** The page's own origin, or an example one where there's no window, such as a test. */
const siteOrigin = (): string => {
  const location: unknown = Reflect.get(globalThis, "location")
  const origin: unknown = typeof location === "object" && location !== null ? Reflect.get(location, "origin") : null
  return typeof origin === "string" && origin.startsWith("http") ? origin : "https://tutor.example"
}

/**
 * `switch`, so a second copy starts its own two seconds instead of losing them to the first one's. A browser that blocks
 * the clipboard leaves the text there to select by hand.
 */
const Copy = Command.make("CopyText", { args: { text: Schema.String }, mode: "switch" }, ({ text }) =>
  copyText(text).pipe(Effect.match({ onSuccess: () => Message.Copied({ text }), onFailure: () => Component.noop }))
)
const Fade = Command.make("FadeCopied", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("2 seconds"), Message.CopyFaded())
)

/** The Meno in the catalogue, offered to start. */
const MENO_COURSE = AppRoute.Courses.href({ search: { start: CourseId.make("plato-meno-70-86") } })
const BILLING = AppRoute.Settings.href({ search: { tab: "billing" } })
const TODAY = AppRoute.Today.href()

/** Each plan's one thing to do: for a visitor, by way of sign-in, which leaves the app. */
const planActions = (signedIn: boolean, signIn: (to: string) => string) =>
  signedIn
    ? {
        Free: { label: "Open your courses", href: AppRoute.Courses.href({ search: {} }), external: false },
        Hosted: { label: "See Plan & billing", href: BILLING, external: false }
      }
    : {
        Free: { label: "Start free", href: signIn(TODAY), external: true },
        Hosted: { label: "Sign in to choose Hosted", href: signIn(BILLING), external: true }
      }

export const LandingPage = Html.component({
  name: "LandingPage",
  /** Signed in: false too while the app hasn't asked yet, so a visitor is offered sign-in from the start. */
  props: Schema.Struct({ signedIn: Schema.Boolean, now: Schema.NullOr(Schema.DateTimeZoned) }),
  model: LandingModel,
  message: Message
}).make({
  init: () => ({
    surface: "claude-code" as const,
    copied: null,
    outlineOpen: false,
    origin: siteOrigin(),
    jurisdiction: "g" as const
  }),
  update: {
    // Focus takes the page to the section, and a keyboard or a screen reader starts there.
    PressedTry: ($) => $.run(HtmlCommand.focus(TryRef, () => Component.noop)),
    PressedConnect: ($) =>
      $.evolve({ surface: "claude-code" }).run(HtmlCommand.focus(ConnectRef, () => Component.noop)),
    PickedSurface: ($, { surface }) => $.evolve({ surface }),
    PressedCopy: ($, { text }) => $.run(Copy.make({ text })),
    Copied: ($, { text }) => $.evolve({ copied: text }).run(Fade.make()),
    CopyFaded: ($) => $.evolve({ copied: null }),
    ToggledOutline: ($, { open }) => $.evolve({ outlineOpen: open }),
    PickedJurisdiction: ($, { jurisdiction }) => $.evolve({ jurisdiction })
  },
  head: () => [Head.title("Learn by being asked")],
  view: (h, model) => {
    const { now, signedIn } = h.props
    const signIn = (to: string) => signInHref(to, model.jurisdiction)
    return h.div.class("l-page").children(
      Masthead(h, { signedIn, signInHref: signIn(TODAY), todayHref: TODAY }),
      h.main
        .class("l-main")
        .attrs({ id: "main", tabindex: "-1" })
        .children(
          h.div.class("l-wrap").children(
            Hero(h, {
              signedIn,
              signInHref: signIn(TODAY),
              onTry: Message.PressedTry(),
              onConnect: Message.PressedConnect()
            })
          ),
          h.section
            .class("l-section l-wrap")
            .ref(TryRef)
            .attrs({ id: "try", tabindex: "-1", "aria-labelledby": "try-title" })
            .children(
              Stack(h, { gap: 3 })
                .class("l-section-head")
                .children(
                  Heading(h, 2).attr("id", "try-title").children("Try a lesson from the Meno"),
                  Text(h, { role: "reading", tone: "quiet" }).children(
                    "Socrates asks a boy which side doubles a square. Answer on the stage as you would in a session. ",
                    "Nothing here is saved, and nothing you type leaves this page."
                  )
                ),
              Sandbox(h, {
                key: "sandbox",
                props: {
                  now,
                  course: signedIn
                    ? { label: "Start the Meno course", href: MENO_COURSE, external: false }
                    : { label: "Sign in to start the Meno course", href: signIn(MENO_COURSE), external: true }
                }
              })
            ),
          // The ways in sit on ink, a band across the whole width, so the page has somewhere to turn.
          h.section
            .class("l-band")
            .ref(ConnectRef)
            .attrs({ id: "connect", tabindex: "-1", "aria-label": "Ways to learn", "data-theme": "dark" })
            .children(
              h.div.class("l-wrap").children(
                ConnectShowcase(h, {
                  surface: model.surface,
                  origin: model.origin,
                  copied: model.copied,
                  onPick: (surface) => Message.PickedSurface({ surface }),
                  onCopy: (text) => Message.PressedCopy({ text })
                })
              )
            ),
          h.section
            .class("l-section l-wrap")
            .attrs({ id: "trust", "aria-label": "Privacy and pricing" })
            .children(
              TrustSection(h, {
                outlineOpen: model.outlineOpen,
                onToggleOutline: (open) => Message.ToggledOutline({ open }),
                signedIn,
                jurisdiction: model.jurisdiction,
                onPickJurisdiction: (jurisdiction) => Message.PickedJurisdiction({ jurisdiction }),
                signInHref: signIn(TODAY),
                planActions: planActions(signedIn, signIn)
              })
            )
        ),
      h.footer
        .class("l-foot")
        .children(
          h.div
            .class("l-foot-inner l-wrap")
            .children(
              h.span
                .class("l-foot-brand")
                .children(BrandMark(h), Text(h, { role: "small", tone: "quiet" }).children(OPEN_SOURCE)),
              signedIn
                ? NavLink(h, { label: "Go to today's reviews", href: TODAY })
                : NavLink(h, { label: "Sign in", href: signIn(TODAY) }).attr("rel", "external")
            )
        )
    )
  }
})
