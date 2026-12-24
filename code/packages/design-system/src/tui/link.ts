/** Links to other screens. The app's router follows them, so no screen has to hear of the press. */
import * as OpenTui from "@effect/ui-opentui/OpenTui"
import { type Context, Effect, Schema } from "effect"
import { Command, Router, UiSchema, type View } from "effect/ui"
import type { NavLinkOptions } from "../options/link.ts"
import { emphasisLook, focusEdges, pressable } from "./action.ts"
import { iconGlyph } from "./icon.ts"
import { keyCap } from "./keys.ts"
import { attribute, color, helper, ink } from "./theme.ts"

const Followed = UiSchema.TaggedEnum({ Followed: {} })

/** Goes where a link points. Its layer asks the app's router, so the app provides it once, beside the router. */
export class FollowLink extends Command.Service<FollowLink>()("@tutor/design-system/tui/FollowLink", {
  args: { href: Schema.String }
}) {
  static readonly layer = this.toLayer(
    Effect.map(
      Router.Router,
      (router): Context.Service.Shape<typeof FollowLink> =>
        ({ href }) =>
          Effect.asVoid(router.navigate(href))
    )
  )
}

const Link = OpenTui.component({
  name: "NavLink",
  props: Schema.Struct({
    label: Schema.String,
    href: Schema.String,
    look: Schema.Literals(["text", "primary", "soft", "plain", "bare"]),
    current: Schema.Boolean,
    glyph: Schema.String,
    shortcut: Schema.String,
    focused: Schema.Boolean
  }),
  model: Schema.Null,
  message: Followed
}).make({
  init: () => null,
  update: {
    Followed: ($) => $.run(FollowLink.make({ href: $.props.href }).pipe(Command.asNoop))
  },
  view: (h) => {
    const { current, focused, glyph, href, label, look, shortcut } = h.props
    const button = look === "text" ? undefined : emphasisLook[look]
    const fill = current && look === "bare" ? ink.key : (button?.bg ?? "transparent")
    return pressable(h, Followed.Followed(), button === undefined ? ink.key : button.fill)
      .attr("href", href)
      .attr("aria-label", label)
      .attr("aria-current", current ? "page" : undefined)
      .focused(focused)
      .style({
        ...focusEdges(fill),
        flexDirection: "row",
        flexShrink: 0,
        alignSelf: "flex-start",
        height: 1,
        columnGap: 1,
        backgroundColor: fill
      })
      .children(
        glyph !== "" && h.text.style({ fg: button?.fg ?? color.text }).children(glyph),
        h.text
          .style({
            fg: current ? color.text : (button?.fg ?? color.text),
            attributes:
              current || look === "primary"
                ? attribute.bold
                : button === undefined
                  ? attribute.underline
                  : attribute.none,
            wrapMode: "none"
          })
          .children(label),
        shortcut !== "" && h.text.style({ fg: button?.key ?? color.textMuted }).children(keyCap(shortcut))
      )
  }
})

export interface TerminalNavLinkOptions extends NavLinkOptions {
  readonly shortcut?: string
  /** Takes the keyboard when it's first drawn. One per screen. */
  readonly focused?: boolean
  /** Tells links to one place apart when a component draws two. */
  readonly key?: string
}

/** A link to another screen. The app's router follows it, so it needs no message. */
export const NavLink = <M>(h: OpenTui.Tags<M>, o: TerminalNavLinkOptions) =>
  Link(helper(h), {
    key: o.key ?? `link:${o.href}`,
    props: {
      label: o.label,
      href: o.href,
      look: o.emphasis ?? "text",
      current: o.current === true,
      glyph: o.icon === undefined ? "" : iconGlyph[o.icon],
      shortcut: o.shortcut ?? "",
      focused: o.focused === true
    }
  })

const Boxed = OpenTui.component({
  name: "LinkBox",
  props: Schema.Struct({
    label: Schema.String,
    href: Schema.String,
    focused: Schema.Boolean
  }),
  model: Schema.Null,
  message: Followed,
  slots: ["content"]
}).make({
  init: () => null,
  update: {
    Followed: ($) => $.run(FollowLink.make({ href: $.props.href }).pipe(Command.asNoop))
  },
  view: (h) =>
    pressable(h, Followed.Followed(), ink.key)
      .attr("href", h.props.href)
      .attr("aria-label", h.props.label)
      .focused(h.props.focused)
      .style({
        ...focusEdges("transparent"),
        flexDirection: "column",
        flexShrink: 1,
        flexGrow: 1
      })
      .children(h.slots.content)
})

export interface LinkBoxOptions {
  /** What it goes to, in words. */
  readonly label: string
  readonly href: string
  readonly focused?: boolean
  /** Tells links to one place apart when a component draws two. */
  readonly key?: string
}

type Drawn = View.Element<typeof Followed.Type, never>

const boxed = (h: OpenTui.Tags<typeof Followed.Type>, o: LinkBoxOptions, content: Drawn) =>
  Boxed(helper(h), {
    key: o.key ?? `link:${o.href}`,
    props: { label: o.label, href: o.href, focused: o.focused === true },
    slots: { content }
  })

/**
 * A row or a card that is a link as a whole, so its words can wrap and it can hold more than words.
 *
 * SAFETY: a slot's content goes through untouched, so its messages and what it needs are the caller's own. The
 * compiler can't follow a slot whose message type is still open, so it's written once for one type and said here for all.
 */
export const LinkBox = boxed as unknown as <M, R = never>(
  h: OpenTui.Tags<M>,
  o: LinkBoxOptions,
  content: OpenTui.NoTextInput<M, R>
) => View.Child<M, R | FollowLink>
