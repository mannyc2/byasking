import * as Ios from "@tutor/design-system/native"
import type { TimeForm } from "@tutor/design-system/options"
import { Facts, Time } from "@tutor/design-system/web"
import { DateTime } from "effect"
import { axis, defineExhibit, type Sync } from "../core/define.ts"
import { composed } from "../core/draw.ts"
import { now } from "./samples.ts"

const offsets: Record<string, Partial<DateTime.DateTime.PartsForMath>> = {
  overdue: { days: -2 },
  now: { seconds: 10 },
  today: { hours: 3 },
  later: { days: 4, hours: 2 },
  far: { days: 42 }
}

const forms: ReadonlyArray<{ readonly form: TimeForm; readonly label: string }> = [
  { form: "relative", label: "How far off" },
  { form: "day", label: "Day" },
  { form: "date", label: "Date" },
  { form: "clock", label: "Time" }
]

export const factsExhibit = defineExhibit({
  id: "facts",
  title: "Facts and Time",
  group: "Primitives",
  summary: "Labelled values, each in its own place, so nothing is ever joined by a separator. Times are said in words.",
  code: ['Facts(h, { layout: "rows" }, [{ label: "Next review", value: Time(h, { at, now, form: "day" }) }])'],
  variants: [axis("layout", "Layout", { columns: "Side by side", rows: "One per line" })],
  states: {
    later: ["This week", "A day this week goes by its name."],
    today: ["Today", "Less than a day away is counted in hours."],
    now: ["Now", "Within half a minute either way."],
    overdue: ["Overdue", "A past day is given as a date, since its name could mean the next."],
    far: ["Next year", "The year appears only when it isn't this one."]
  },
  defaultViewport: "tablet",
  ...composed(({ draw, Stack, Text }, ctx) => {
    const at = DateTime.add(now, offsets[ctx.state] ?? { days: 4 })
    const layout = ctx.option("layout", ["columns", "rows"])
    return Stack({ gap: 6 }).children(
      draw(Facts<Sync>, Ios.Facts, { layout }, [
        { label: "Source", value: "Meno, 80d to 86c" },
        { label: "Translator", value: "G. M. A. Grube" },
        { label: "Skills", value: "12" }
      ]),
      Text({ role: "label" }).children("The next review, in each form"),
      draw(
        Facts<Sync>,
        Ios.Facts,
        { layout },
        forms.map(({ form, label }) => ({
          label,
          value: draw(Time<Sync>, Ios.Time, { at, now, form, nowrap: true })
        }))
      )
    )
  })
})
