import * as Ios from "@tutor/design-system/native"
import type { TimeForm } from "@tutor/design-system/options"
import { Facts, Stack, Text, Time } from "@tutor/design-system/web"
import { DateTime } from "effect"
import { defineExhibit, type RenderContext, variantValue } from "../core/exhibit.ts"

/** A fixed moment, so a URL always shows the same thing. */
const now = DateTime.makeZonedUnsafe("2026-12-19T10:20:00Z", { timeZone: "Europe/Athens" })

const offsets: Record<string, Partial<DateTime.DateTime.PartsForMath>> = {
  overdue: { days: -2 },
  now: { seconds: 10 },
  today: { hours: 3 },
  later: { days: 4, hours: 2 },
  far: { days: 42 }
}

const at = (ctx: RenderContext<unknown>) => DateTime.add(now, offsets[ctx.state] ?? { days: 4 })

const forms: ReadonlyArray<{ readonly form: TimeForm; readonly label: string }> = [
  { form: "relative", label: "How far off" },
  { form: "day", label: "Day" },
  { form: "date", label: "Date" },
  { form: "clock", label: "Time" }
]

const layout = (ctx: RenderContext<unknown>) =>
  variantValue(ctx.variants, "layout", "columns") === "rows" ? "rows" : "columns"

export const factsExhibit = defineExhibit({
  id: "facts",
  title: "Facts and Time",
  group: "Primitives",
  kind: "primitive",
  summary: "Labelled values, each in its own place, so nothing is ever joined by a separator. Times are said in words.",
  code: ['Facts(h, { layout: "rows" }, [{ label: "Next review", value: Time(h, { at, now, form: "day" }) }])'],
  variants: [
    {
      key: "layout",
      label: "Layout",
      defaultValue: "columns",
      options: [
        { value: "columns", label: "Side by side" },
        { value: "rows", label: "One per line" }
      ]
    }
  ],
  states: [
    { id: "later", label: "This week", description: "A day this week goes by its name." },
    { id: "today", label: "Today", description: "Less than a day away is counted in hours." },
    { id: "now", label: "Now", description: "Within half a minute either way." },
    {
      id: "overdue",
      label: "Overdue",
      description: "A past day is given as a date, since its name could mean the next."
    },
    { id: "far", label: "Next year", description: "The year appears only when it isn't this one." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "tablet",
  renderWeb: (h, ctx) =>
    Stack(h, { gap: 6 }).children(
      Facts(h, { layout: layout(ctx) }, [
        { label: "Source", value: "Meno, 80d to 86c" },
        { label: "Translator", value: "G. M. A. Grube" },
        { label: "Skills", value: "12" }
      ]),
      Text(h, { role: "label" }).children("The next review, in each form"),
      Facts(
        h,
        { layout: layout(ctx) },
        forms.map(({ form, label }) => ({ label, value: Time(h, { at: at(ctx), now, form, nowrap: true }) }))
      )
    ),
  renderNative: (h, ctx) =>
    Ios.Stack(h, { gap: 6 }).children(
      Ios.Facts(h, { layout: layout(ctx) }, [
        { label: "Source", value: "Meno, 80d to 86c" },
        { label: "Translator", value: "G. M. A. Grube" },
        { label: "Skills", value: "12" }
      ]),
      Ios.Text(h, { role: "label" }).children("The next review, in each form"),
      Ios.Facts(
        h,
        { layout: layout(ctx) },
        forms.map(({ form, label }) => ({ label, value: Ios.Time(h, { at: at(ctx), now, form, nowrap: true }) }))
      )
    )
})
