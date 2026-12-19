import * as Ios from "@tutor/design-system/native"
import type { BarPlotOptions, LinePlotOptions } from "@tutor/design-system/options"
import { BarPlot, LinePlot, Stack, Text } from "@tutor/design-system/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const TARGET = 0.9
/** How likely recall is, `days` after a review that set a stability of `stability` days. */
const recall = (days: number, stability: number) => (1 + (19 / 81) * (days / stability)) ** -0.5

const LAST_REVIEW = 12
/** One review on day 0 and one on day 12, which makes the line jump back up. */
const curve = Array.from({ length: 61 }, (_, i) => i / 2).flatMap((day) => {
  if (day < LAST_REVIEW) return [{ x: day, y: recall(day, 6) }]
  const after = { x: day, y: recall(day - LAST_REVIEW, 14) }
  return day === LAST_REVIEW ? [{ x: day, y: recall(day, 6) }, after] : [after]
})

const linePlot = (overdue: boolean): LinePlotOptions => {
  const now = overdue ? 29 : 18
  return {
    label: overdue
      ? "The chance you recall this has been below 90 percent for three days."
      : "The chance you recall this falls to 90 percent in eight days.",
    x: { from: 0, to: 30 },
    y: { from: 0.75, to: 1 },
    points: curve,
    target: { at: TARGET, label: "90% target" },
    now: { at: now, label: "Now" },
    marks: [
      { x: LAST_REVIEW + 14, y: TARGET, form: "ring" },
      { x: now, y: recall(now - LAST_REVIEW, 14), form: "dot", attention: overdue }
    ],
    ticks: [
      { at: 0, label: "1 December" },
      { at: 30, label: "31 December" }
    ]
  }
}

const counts = [6, 2, 0, 5, 9, 3, 1, 4, 4, 2, 7, 0, 3, 2]
const days = ["Friday", "Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"]

const barPlot = <M>(ctx: RenderContext<M>): BarPlotOptions<M> => ({
  label: "Reviews due in the next two weeks",
  height: 96,
  bars: counts.map((value, i) => {
    const day = days[i % days.length] ?? ""
    return {
      key: `day-${i}`,
      value,
      tick: i === 0 ? "Today" : i % 7 === 0 ? day.slice(0, 3) : "",
      words: `${i === 0 ? "Today" : i < 7 ? day : `${day} next week`}, ${value} ${value === 1 ? "review" : "reviews"}`,
      current: i === 0
    }
  }),
  picked: ctx.state === "picked" ? "day-4" : null,
  onPick: () => ctx.onSync({ state: ctx.state === "picked" ? "recall" : "picked" })
})

const sentence = (overdue: boolean) =>
  overdue ? "You'd probably have to work this out again." : "You'll likely recall this for another week."

const PICKED = "On Tuesday, 9 reviews come up."

export const plotExhibit = defineExhibit({
  id: "plot",
  title: "Charts",
  group: "Primitives",
  kind: "primitive",
  summary: "LinePlot and BarPlot. A sentence says what a chart shows; the chart is there for the shape.",
  code: [
    'LinePlot(h, { label, x, y, points, target: { at: 0.9, label: "90% target" }, now: { at, label: "Now" } })',
    "BarPlot(h, { label, bars, picked, onPick })"
  ],
  variants: [],
  states: [
    { id: "recall", label: "On track", description: "The ring is the next review, where the line meets the target." },
    { id: "overdue", label: "Below target", description: "The dot takes the highlighter, the only colour here." },
    { id: "picked", label: "A day picked", description: "The page says more about that day." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "phone",
  renderWeb: (h, ctx) => {
    const overdue = ctx.state === "overdue"
    return Stack(h, { gap: 8 }).children(
      Stack(h, { gap: 4 }).children(
        Text(h, { role: "reading" }).children(sentence(overdue)),
        LinePlot(h, linePlot(overdue))
      ),
      Stack(h, { gap: 3 }).children(BarPlot(h, barPlot(ctx)), ctx.state === "picked" && Text(h).children(PICKED))
    )
  },
  renderNative: (h, ctx) => {
    const overdue = ctx.state === "overdue"
    return Ios.Stack(h, { gap: 8 }).children(
      Ios.Stack(h, { gap: 4 }).children(
        Ios.Text(h, { role: "reading" }).children(sentence(overdue)),
        Ios.LinePlot(h, linePlot(overdue))
      ),
      Ios.Stack(h, { gap: 3 }).children(
        Ios.BarPlot(h, barPlot(ctx)),
        ctx.state === "picked" && Ios.Text(h).children(PICKED)
      )
    )
  }
})
