/** One learner's store, reached from every surface: a tab for each way in, with what to do and what to copy. */
import { Code, CodeLine, Command, Facts, Heading, Stack, Tabs, Text } from "@tutor/design-system/web"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import {
  guideFor,
  mcpAddress,
  type Surface,
  SURFACE_TABS,
  type SurfaceGuide,
  TERMINAL_TODAY,
  terminalSignIn,
  tokenConfig
} from "./surfaces.logic.ts"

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

/** What a surface shows beside its steps, besides the one thing to copy. */
const beside = <M>(h: Html.H<M>, o: ConnectShowcaseOptions<M>): View.Content<M, never> | null => {
  switch (o.surface) {
    case "claude-code":
      return Stack(h, { gap: 2 }).children(
        Text(h, { role: "small", tone: "quiet" }).children("With a personal token instead, in .mcp.json:"),
        lines(h, "Claude Code's config, with a token", tokenConfig(mcpAddress(o.origin)))
      )
    case "terminal":
      return Stack(h, { gap: 4 }).children(
        lines(h, "The terminal app signing in", terminalSignIn(o.origin)),
        lines(h, "The terminal app's first screen", TERMINAL_TODAY)
      )
    default:
      return null
  }
}

/** The steps, then what to copy and the facts, then what a surface shows beside: one column, so code is never cut. */
const panel = <M>(h: Html.H<M>, guide: SurfaceGuide, o: ConnectShowcaseOptions<M>) =>
  Stack(h, { gap: 6 }).children(
    Stack(h, { gap: 4 })
      .class("l-guide")
      .children(
        Text(h, { role: "reading" }).children(guide.lead),
        h.ol.class("l-steps").children(guide.steps.map((step, i) => h.li.key(`${i}`).children(Text(h).children(step)))),
        guide.copy !== undefined &&
          Command(h, {
            label: guide.copy.label,
            command: guide.copy.text,
            copied: o.copied === guide.copy.text,
            onCopy: o.onCopy(guide.copy.text)
          }),
        Facts(h, { layout: "rows" }, guide.facts)
      ),
    beside(h, o)
  )

export const ConnectShowcase = <M>(h: Html.H<M>, o: ConnectShowcaseOptions<M>) =>
  Stack(h, { gap: 6 }).children(
    Heading(h, 2).children("One store, wherever you learn"),
    Text(h, { role: "reading", tone: "quiet" }).children(
      "Whichever agent or screen you use, each check, level and review lands in the same place, and it's yours alone."
    ),
    Tabs(
      h,
      { key: "surfaces", label: "Ways to learn", value: o.surface, tabs: SURFACE_TABS, onPick: o.onPick },
      panel(h, guideFor(o.surface, o.origin), o)
    )
  )
