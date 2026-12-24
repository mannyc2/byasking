/** One learner's record, reached from every surface: a tab for each way in, with what to do and what to copy. */
import { Code, CodeLine, Command, Facts, Heading, Stack, Tabs, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { BrowserShot, ClaudeAiShot, ClaudeCodeShot } from "./previewsAgent.ts"
import { IphoneShot, TerminalShot } from "./previewsDevice.ts"
import { guideFor, hostOf, type Surface, SURFACE_TABS, type SurfaceGuide, terminalSignIn } from "./surfaces.logic.ts"

export interface ConnectShowcaseOptions<M> {
  readonly surface: Surface
  /** The site the page was loaded from, which is the address agents use. */
  readonly origin: string
  /** The text copied last, for a moment after. */
  readonly copied: string | null
  readonly onPick: (surface: Surface) => M
  readonly onCopy: (text: string) => M
}

const lines = <M>(h: Html.H<M>, label: string, texts: ReadonlyArray<string>) =>
  Code(h, label).children(
    texts.map((text, i) =>
      CodeLine(h, { number: i + 1 })
        .key(`${i}`)
        .children(text)
    )
  )

/** The surface itself, as a picture of its screen. */
const shot = <M>(h: Html.H<M>, o: ConnectShowcaseOptions<M>) => {
  switch (o.surface) {
    case "claude-code":
      return ClaudeCodeShot(h)
    case "claude-ai":
      return ClaudeAiShot(h)
    case "terminal":
      return TerminalShot(h)
    case "ios":
      return IphoneShot(h)
    case "browser":
      return BrowserShot(h, hostOf(o.origin))
  }
}

/** The steps, what to copy and the facts on one side; the surface's screen on the other. */
const panel = <M>(h: Html.H<M>, guide: SurfaceGuide, o: ConnectShowcaseOptions<M>) =>
  h.div.class("l-surface").children(
    Stack(h, { gap: 5 })
      .class("l-guide")
      .children(
        Text(h).class("l-guide-lead").children(guide.lead),
        h.ol.class("l-steps").children(
          guide.steps.map((step, i) =>
            h.li.key(`${i}`).children(
              h.span
                .class("l-step-n")
                .attr("aria-hidden", "true")
                .children(String(i + 1)),
              Text(h).children(step)
            )
          )
        ),
        guide.copy !== undefined &&
          Command(h, {
            label: guide.copy.label,
            command: guide.copy.text,
            copied: o.copied === guide.copy.text,
            onCopy: o.onCopy(guide.copy.text)
          }),
        Facts(h, { layout: "rows" }, guide.facts),
        // What the terminal prints to sign in.
        o.surface === "terminal" && lines(h, "The terminal app signing in", terminalSignIn(o.origin))
      ),
    h.div.class("l-surface-shot").children(shot(h, o))
  )

export const ConnectShowcase = <M>(h: Html.H<M>, o: ConnectShowcaseOptions<M>) =>
  Stack(h, { gap: 8 }).children(
    Stack(h, { gap: 3 })
      .class("l-section-head")
      .children(
        Heading(h, 2).children("One record, wherever you learn"),
        Text(h, { tone: "quiet" }).children(
          "Start on the train and go on at your desk. Every answer, level and review is kept in the same place, and it's yours alone."
        )
      ),
    Tabs(
      h,
      { key: "surfaces", label: "Ways to learn", value: o.surface, tabs: SURFACE_TABS, onPick: o.onPick },
      panel(h, guideFor(o.surface, o.origin), o)
    )
  )
