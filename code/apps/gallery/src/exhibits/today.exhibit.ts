import { Box, Heading, Pressable, Row, row, Span, Stack, stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { defineExhibit, variantValue } from "../core/exhibit.ts"

interface ReviewItem {
  readonly id: string
  readonly skill: string
  readonly course: string
  readonly level: number
  readonly due: string
}

const REVIEWS: ReadonlyArray<ReviewItem> = [
  { id: "r1", skill: "Meno's paradox", course: "Plato's Meno", level: 3, due: "Now" },
  { id: "r2", skill: "Recollection", course: "Plato's Meno", level: 1, due: "Today" },
  { id: "r3", skill: "Layers and services", course: "Effect 4", level: 4, due: "Friday" }
]

const meterBar = (level: number): string => "▰".repeat(level) + "▱".repeat(5 - level)

const LevelDots = <M>(h: Html.H<M>, level: number) =>
  row(h.span.class("g-meter").attr("aria-label", `Level ${level} of 5`), { gap: 1 }).children(
    [1, 2, 3, 4, 5].map((step) => h.span.key(String(step)).class(`g-meter-seg ${step <= level ? "g-meter-on" : ""}`))
  )

const LiveDot = <M>(h: Html.H<M>, connecting: boolean) =>
  row(h.span.class("g-live"), { gap: 2 })
    .attr("data-connecting", connecting ? "" : undefined)
    .children(
      h.span.class("g-live-dot").attr("aria-hidden", "true"),
      Span(h, { role: "small", tone: "muted" }).children(connecting ? "Connecting" : "Live")
    )

export const todayScreenExhibit = defineExhibit({
  id: "today-screen",
  title: "Today screen",
  group: "Screens",
  kind: "screen",
  summary:
    "Due reviews, active agent live indicator, and course progress shown as hairline rows with one ink primary action.",
  code: [
    'Row(h, { justify: "between" }).children(Heading(h, 1).children("Today"), LiveDot(h, false))',
    'Pressable(h, { label: "Start review", emphasis: "primary" })'
  ],
  variants: [
    {
      key: "density",
      label: "Row density",
      defaultValue: "comfortable",
      options: [
        { value: "comfortable", label: "Comfortable (56px)" },
        { value: "compact", label: "Compact (36px)" }
      ]
    }
  ],
  states: [
    { id: "due", label: "Reviews due", description: "Two reviews due now plus an active agent session." },
    { id: "quiet", label: "Caught up", description: "Nothing due today; next review scheduled for Friday." },
    { id: "empty", label: "First run", description: "New learner with no courses enrolled yet." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "terminal", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const compact = variantValue(ctx.variants, "density", "comfortable") === "compact" || ctx.surface === "mcp-inline"
    return Stack(h, { gap: compact ? 4 : 6 })
      .class("g-today")
      .children(
        Row(h, { justify: "between", wrap: true, gap: 3 }).children(
          Stack(h, { gap: 1 }).children(
            Heading(h, 1).children("Today"),
            ctx.state === "due" &&
              Text(h, { role: "small", tone: "quiet" }).children("Claude Code is tutoring Meno's paradox now.")
          ),
          ctx.state === "due" && LiveDot(h, false)
        ),
        ctx.state === "empty"
          ? Box(h, { pad: 5, surface: "surface", line: true, radius: 3 }).children(
              Stack(h, { gap: 3, align: "start" }).children(
                Text(h).children("You have no courses yet. Start with a question or connect your agent."),
                Pressable(h, { label: "Start a course", emphasis: "primary", onPress: ctx.onSync({ state: "due" }) })
              )
            )
          : ctx.state === "quiet"
            ? Stack(h, { gap: 3 }).children(
                Text(h, { role: "reading" }).children("You are caught up for today. Your next review is on Friday."),
                Row(h, { gap: 3 }).children(
                  Pressable(h, {
                    label: "Show due state",
                    emphasis: "plain",
                    size: "small",
                    onPress: ctx.onSync({ state: "due" })
                  })
                )
              )
            : Stack(h, { gap: 4 }).children(
                stack(h.ul.class(`g-rows ${compact ? "g-rows-compact" : ""}`), { gap: 0 }).children(
                  REVIEWS.map((item, idx) =>
                    row(h.li.class("g-row-item"), { gap: 3, justify: "between" })
                      .key(item.id)
                      .children(
                        Stack(h, { gap: 1 })
                          .class("p-grow")
                          .children(
                            Span(h, { role: "label" }).children(item.skill),
                            Span(h, { role: "small", tone: "muted" }).children(item.course)
                          ),
                        LevelDots(h, item.level),
                        Span(h, { role: "small", tone: "muted", nowrap: true }).children(item.due),
                        Pressable(h, {
                          label: idx === 0 ? "Review" : "Open",
                          emphasis: idx === 0 ? "primary" : "plain",
                          size: "small",
                          onPress: ctx.onSync({ state: idx === 0 ? "quiet" : "due" })
                        })
                      )
                  )
                )
              )
      )
  },
  renderTerminal: (h, ctx) =>
    h.div.class("g-tui-body").children(
      h.div
        .class("g-tui-bar")
        .children(
          h.span.class("g-tui-bold").children("Today"),
          ctx.state === "due" && h.span.class("g-tui-muted").children("● Live  Claude Code")
        ),
      ctx.state === "empty"
        ? h.div.class("g-tui-line").children("No courses yet. Press n to start a course.")
        : ctx.state === "quiet"
          ? h.div.class("g-tui-line").children("Caught up for today. Next review on Friday.")
          : h.div.class("g-tui-tree").children(
              REVIEWS.map((item, idx) =>
                h.button
                  .attr("type", "button")
                  .key(item.id)
                  .class(`g-tui-row ${idx === 0 ? "g-tui-invert" : ""}`)
                  .on("click", ctx.onSync({ state: idx === 0 ? "quiet" : "due" }))
                  .children(`${idx === 0 ? ">" : " "} ${item.skill.padEnd(20)} ${meterBar(item.level)}  ${item.due}`)
              )
            ),
      h.div.class("g-tui-footer").children("enter review   j/k move   s courses   q quit")
    ),
  renderIos: (h, ctx) =>
    Stack(h, { gap: 4 })
      .class("g-ios-content")
      .children(
        Row(h, { justify: "between" }).children(
          Heading(h, 2).children("Today"),
          ctx.state === "due" && LiveDot(h, false)
        ),
        ctx.state === "empty"
          ? Text(h, { role: "body", tone: "quiet" }).children("You have no courses yet. Start with a question.")
          : ctx.state === "quiet"
            ? Text(h, { role: "reading" }).children("You are caught up for today. Next review is Friday.")
            : Stack(h, { gap: 0 })
                .class("g-rows")
                .children(
                  REVIEWS.map((item) =>
                    row(h.div.class("g-row-item"), { gap: 3, justify: "between" })
                      .key(item.id)
                      .children(
                        Stack(h, { gap: 0 })
                          .class("p-grow")
                          .children(
                            Span(h, { role: "label" }).children(item.skill),
                            Span(h, { role: "small", tone: "muted" }).children(item.course)
                          ),
                        Stack(h, { gap: 1, align: "end" }).children(
                          LevelDots(h, item.level),
                          Span(h, { role: "small", tone: "muted" }).children(item.due)
                        )
                      )
                  )
                ),
        ctx.state === "due" &&
          Pressable(h, { label: "Start review", emphasis: "primary", onPress: ctx.onSync({ state: "quiet" }) }).class(
            "g-ios-primary"
          )
      )
})
