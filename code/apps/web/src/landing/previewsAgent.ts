/**
 * Pictures of the tutor where an agent or a browser runs it: Claude Code calling the tutor's tools, claude.ai's
 * connector, and a session in a browser tab. Each is one image to a screen reader, named for what it shows; the words
 * inside are what the real screen would say.
 */
import { Kbd, Span } from "@tutor/design-system/web"
import { BrandMark } from "@tutor/ui/web"
import type { Html } from "effect/ui/html"
import { Glyph } from "./glyphs.ts"

/** A picture of a screen: one image, named for what it shows. */
export const Frame = <M>(h: Html.H<M>, kind: string, label: string) =>
  h.div.class("l-shot").attrs({ role: "img", "aria-label": label, "data-shot": kind })

/** A window's title bar: three dots in ink, and its title. */
export const TitleBar = <M>(h: Html.H<M>, title: string) =>
  h.div
    .class("l-shot-bar")
    .children(
      h.span.class("l-dots").attr("aria-hidden", "true").children(h.span, h.span, h.span),
      h.span.class("l-shot-title").children(title)
    )

/** The square on the diagonal, small, as the stage shows it. */
const MiniFigure = <M>(h: Html.H<M>) =>
  h.svg
    .class("l-mini-figure")
    .attrs({ viewBox: "0 0 48 48", "aria-hidden": "true" })
    .children(
      h.rect.class("l-mini-grid").attrs({ x: "4", y: "4", width: "40", height: "40" }),
      h.rect.class("l-mini-first").attrs({ x: "4", y: "4", width: "20", height: "20" }),
      h.polygon.class("l-mini-tilted").attrs({ points: "24,4 44,24 24,44 4,24" }),
      h.path.class("l-mini-diagonal").attr("d", "M4 24 24 4")
    )

/** The stage a tool call puts up, small: live, with its caption. */
const StageBadge = <M>(h: Html.H<M>, caption: string) =>
  h.div
    .class("l-badge")
    .children(
      MiniFigure(h),
      h.div
        .class("l-badge-words")
        .children(Span(h, { role: "small", tone: "quiet" }).children("On the stage"), h.span.children(caption))
    )

/** A tool call as Claude Code prints it, and what came back. */
const call = <M>(h: Html.H<M>, tool: string, args: string, result: string) =>
  h.div
    .class("l-term-call")
    .key(tool)
    .children(
      h.div.children(
        h.span.class("l-term-dot"),
        h.b.children(`tutor ${tool}`),
        h.span.class("l-term-args").children(args)
      ),
      h.div.class("l-term-result").children(result)
    )

export const ClaudeCodeShot = <M>(h: Html.H<M>) =>
  Frame(
    h,
    "claude-code",
    "Claude Code calling the tutor's show_beat and record_check, with the stage live beside it"
  ).children(
    h.div
      .class("l-term")
      .children(
        TitleBar(h, "claude"),
        h.div
          .class("l-term-body")
          .children(
            h.div
              .class("l-term-ask")
              .children(h.span.class("l-term-prompt").children(">"), "why does the diagonal double the square?"),
            call(h, "show_beat", "(plato-meno, beat 3)", "On the stage: the square on the diagonal"),
            call(h, "record_check", "(doubling, correct)", "Level 2, next review in 2 days"),
            h.div.class("l-term-ask").children(h.span.class("l-term-prompt").children(">"), h.span.class("l-caret"))
          )
      ),
    StageBadge(h, "The square on the diagonal holds 8.")
  )

export const ClaudeAiShot = <M>(h: Html.H<M>) =>
  Frame(
    h,
    "claude-ai",
    "claude.ai's connector for the tutor, signed in with OAuth, handing a lesson to the stage"
  ).children(
    h.div
      .class("l-connector")
      .children(
        h.div.class("l-connector-head").children(h.span.class("l-shot-title").children("Connectors")),
        h.div
          .class("l-connector-row")
          .children(
            BrandMark(h),
            h.div
              .class("l-connector-name")
              .children(h.b.children("Socratic tutor"), h.span.children("Custom connector")),
            h.span.class("l-chip").children(Glyph(h, "check"), "Connected")
          ),
        h.ul
          .class("l-connector-scopes")
          .children(
            ["Signed in with OAuth 2.1", "Reads your courses", "Records each check"].map((scope) =>
              h.li.key(scope).children(Glyph(h, "check"), scope)
            )
          )
      ),
    StageBadge(h, "Claude asks. You answer on the picture.")
  )

/** A line of the session's code, with the line the step is about set apart. */
const codeLine = <M>(h: Html.H<M>, n: number, text: string, on: boolean) =>
  h.div
    .class("l-mini-line")
    .key(`${n}`)
    .attr("data-on", on ? "" : undefined)
    .children(h.span.class("l-mini-num").children(String(n)), text)

export const BrowserShot = <M>(h: Html.H<M>, host: string) =>
  Frame(h, "browser", "A session in the browser: the stage with code a step at a time, and its caption").children(
    h.div
      .class("l-browser")
      .children(
        h.div
          .class("l-browser-bar")
          .children(
            h.span.class("l-dots").attr("aria-hidden", "true").children(h.span, h.span, h.span),
            h.span.class("l-address").children(`${host}/sessions/plato-meno`)
          ),
        h.div
          .class("l-browser-stage")
          .children(
            h.div
              .class("l-browser-split")
              .children(
                h.div
                  .class("l-mini-code")
                  .children(
                    codeLine(h, 1, "const side = 2", false),
                    codeLine(h, 2, "const area = side * side", false),
                    codeLine(h, 3, "const diagonal = Math.hypot(side, side)", true)
                  ),
                MiniFigure(h)
              ),
            h.p.class("l-browser-caption").children("What is the diagonal squared?"),
            h.div
              .class("l-browser-answer")
              .children(h.span.children("Type an answer"), h.span.class("l-browser-keys").children(Kbd(h, "Enter")))
          )
      )
  )
