/**
 * The public front door at /welcome: what the tutor is, a lesson to try with no account, the ways in to one learner's
 * store, and where that store lives. It draws its own page, with no nav, since a visitor has nowhere in the app to go
 * yet. Everything on it runs in the browser.
 */
import "../landing/landing.css"
import { CourseId } from "@tutor/domain"
import { Heading, NavLink, Pressable, Row, Stack, Text } from "@tutor/design-system/web"
import { Effect, Schema } from "effect"
import { Command, Component, Head, UiSchema } from "effect/ui"
import { Html, HtmlCommand } from "effect/ui/html"
import { ConnectShowcase } from "../landing/connectShowcase.ts"
import { Sandbox } from "../landing/sandbox.web.ts"
import { Surface } from "../landing/surfaces.logic.ts"
import { OPEN_SOURCE } from "../landing/trust.logic.ts"
import { TrustSection } from "../landing/trustSection.ts"
import { AppRoute, signInHref } from "../routes.ts"

const Message = UiSchema.TaggedEnum({
  PressedTry: {},
  PressedConnect: {},
  PickedSurface: { surface: Surface },
  PressedCopy: { text: Schema.String },
  Copied: { text: Schema.String },
  FailedCopy: {},
  CopyFaded: {},
  ToggledOutline: { open: Schema.Boolean }
})

const LandingModel = Schema.Struct({
  surface: Surface,
  /** What was copied, for a moment after. */
  copied: Schema.NullOr(Schema.String),
  outlineOpen: Schema.Boolean,
  /** The site the page came from: the address agents are given. */
  origin: Schema.String
})

const TryRef = Html.ref("Landing.try", "section")
const ConnectRef = Html.ref("Landing.connect", "section")

/** The page's own origin, or an example one where there's no window, such as a test. */
const siteOrigin = (): string => {
  const location: unknown = Reflect.get(globalThis, "location")
  const origin: unknown = typeof location === "object" && location !== null ? Reflect.get(location, "origin") : null
  return typeof origin === "string" && origin.startsWith("http") ? origin : "https://tutor.example"
}

/** `switch`, so a second copy starts its own two seconds instead of losing them to the first one's. */
const Copy = Command.make("CopyText", { args: { text: Schema.String }, mode: "switch" }, ({ text }) =>
  Effect.tryPromise(() => globalThis.navigator.clipboard.writeText(text)).pipe(
    Effect.match({ onSuccess: () => Message.Copied({ text }), onFailure: () => Message.FailedCopy() })
  )
)
const Fade = Command.make("FadeCopied", { mode: "switch" }, () =>
  Effect.as(Effect.sleep("2 seconds"), Message.CopyFaded())
)

/** The Meno in the catalogue, offered to start. */
const MENO_COURSE = AppRoute.Courses.href({ search: { start: CourseId.make("plato-meno") } })

export const LandingPage = Html.component({
  name: "LandingPage",
  /** Signed in: false too while the app hasn't asked yet, so a visitor is offered sign-in from the start. */
  props: Schema.Struct({ signedIn: Schema.Boolean, now: Schema.NullOr(Schema.DateTimeZoned) }),
  model: LandingModel,
  message: Message
}).make({
  init: () => ({ surface: "claude-code", copied: null, outlineOpen: false, origin: siteOrigin() }),
  update: {
    // Focus takes the page to the section, and a keyboard or a screen reader starts there.
    PressedTry: ($) => $.run(HtmlCommand.focus(TryRef, () => Component.noop)),
    PressedConnect: ($) =>
      $.evolve({ surface: "claude-code" }).run(HtmlCommand.focus(ConnectRef, () => Component.noop)),
    PickedSurface: ($, { surface }) => $.evolve({ surface }),
    PressedCopy: ($, { text }) => $.run(Copy.make({ text })),
    Copied: ($, { text }) => $.evolve({ copied: text }).run(Fade.make()),
    FailedCopy: ($) => $.model,
    CopyFaded: ($) => $.evolve({ copied: null }),
    ToggledOutline: ($, { open }) => $.evolve({ outlineOpen: open })
  },
  head: () => [Head.title("Learn by being asked")],
  view: (h, model) => {
    const { now, signedIn } = h.props
    const signIn = signInHref(AppRoute.Today.href())
    const account = signedIn
      ? NavLink(h, { label: "Go to today's reviews", href: AppRoute.Today.href(), emphasis: "plain" })
      : NavLink(h, { label: "Sign in", href: signIn, emphasis: "plain" }).attr("rel", "external")
    return h.div.class("l-page").children(
      h.header.class("l-bar").children(Text(h, { role: "label" }).children("Socratic tutor"), account),
      h.main
        .class("l-main")
        .attrs({ id: "main", tabindex: "-1" })
        .children(
          Stack(h, { gap: 6 })
            .class("l-hero")
            .children(
              Heading(h, 1).children("Teaches by asking."),
              Text(h, { role: "reading" })
                .class("l-lede")
                .children(
                  "Keeps every check, level and review in your own store, from any agent or right in the browser."
                ),
              Row(h, { gap: 3, wrap: true }).children(
                Pressable(h, { label: "Try a 60-second lesson", emphasis: "primary", onPress: Message.PressedTry() }),
                !signedIn && NavLink(h, { label: "Sign in", href: signIn, emphasis: "plain" }).attr("rel", "external"),
                Pressable(h, { label: "Connect Claude Code", onPress: Message.PressedConnect() })
              )
            ),
          h.section
            .class("l-section")
            .ref(TryRef)
            .attrs({ id: "try", tabindex: "-1", "aria-labelledby": "try-title" })
            .children(
              Stack(h, { gap: 2 }).children(
                Heading(h, 2).attr("id", "try-title").children("Try a lesson from the Meno"),
                Text(h, { tone: "quiet" }).children(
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
                    : { label: "Sign in to start the Meno course", href: signInHref(MENO_COURSE), external: true }
                }
              })
            ),
          h.section
            .class("l-section")
            .ref(ConnectRef)
            .attrs({ id: "connect", tabindex: "-1", "aria-label": "Ways to learn" })
            .children(
              ConnectShowcase(h, {
                surface: model.surface,
                origin: model.origin,
                copied: model.copied,
                onPick: (surface) => Message.PickedSurface({ surface }),
                onCopy: (text) => Message.PressedCopy({ text })
              })
            ),
          h.section
            .class("l-section")
            .attrs({ id: "trust", "aria-label": "Privacy and pricing" })
            .children(
              TrustSection(h, {
                outlineOpen: model.outlineOpen,
                onToggleOutline: (open) => Message.ToggledOutline({ open })
              })
            )
        ),
      h.footer
        .class("l-foot")
        .children(
          Text(h, { role: "small", tone: "quiet" }).children(OPEN_SOURCE),
          signedIn
            ? NavLink(h, { label: "Go to today's reviews", href: AppRoute.Today.href() })
            : NavLink(h, { label: "Sign in", href: signIn }).attr("rel", "external")
        )
    )
  }
})
