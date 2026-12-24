/**
 * Pictures of the tutor's own apps: byasking in a terminal, drawn the way OpenTUI lays it out, and the iPhone app's
 * Today screen. The rows and keys are the apps' own.
 */
import { Kbd } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { Frame, TitleBar } from "./previewsAgent.ts"

/** The reviews both apps list on Today, oldest first, as their rows say them. Each has its own Review. */
const DUE: ReadonlyArray<{
  readonly skill: string
  readonly course: string
  readonly due: string
}> = [
  { skill: "Truth tables", course: "Logic", due: "Overdue" },
  { skill: "Doubling the square", course: "Meno", due: "Due now" },
  { skill: "Recollection", course: "Meno", due: "Due now" }
]

/** byasking's keys, each beside what it does, as its foot shows them. */
const KEYS: ReadonlyArray<readonly [string, string]> = [
  ["1", "Today"],
  ["2", "Courses"],
  ["3", "History"],
  ["Enter", "Review"],
  ["?", "Keys"],
  ["q", "Quit"]
]

export const TerminalShot = <M>(h: Html.H<M>) =>
  Frame(h, "terminal", "byasking in a terminal: Today, with three reviews due and its keys along the foot").children(
    h.div.class("l-term").children(
      TitleBar(h, "byasking"),
      h.div.class("l-tui").children(
        h.div.class("l-tui-box").children(
          h.span.class("l-tui-legend").children("Today"),
          h.div.class("l-tui-lead").children(h.b.children("3 reviews are due"), ", and 1 is overdue."),
          h.div.class("l-tui-rows").children(
            DUE.map(({ course, due, skill }, i) =>
              h.div
                .class("l-tui-row")
                .key(skill)
                .attr("data-on", i === 0 ? "" : undefined)
                .children(
                  h.span.children(i === 0 ? "›" : " "),
                  h.span.children(skill),
                  h.span.class("l-tui-course").children(course),
                  h.span.children(due),
                  h.span.children("Review")
                )
            )
          )
        ),
        h.div.class("l-tui-keys").children(KEYS.map(([key, does]) => h.span.key(key).children(Kbd(h, key), does)))
      )
    )
  )

/** The tab bar along the foot of the app, as the system draws it. */
const TABS = ["Today", "Courses", "History", "Settings"]

export const IphoneShot = <M>(h: Html.H<M>) =>
  Frame(h, "ios", "The iPhone app's Today screen: the reviews due, each with its own Review").children(
    h.div.class("l-phone").children(
      h.div
        .class("l-phone-status")
        .children(h.span.children("9:41"), h.span.class("l-phone-island"), h.span.class("l-phone-battery")),
      h.div.class("l-phone-screen").children(
        h.div.class("l-phone-title").children("Today"),
        h.div.class("l-phone-sub").children("3 reviews are due"),
        h.div.class("l-phone-list").children(
          DUE.map(({ course, due, skill }) =>
            h.div
              .class("l-phone-row")
              .key(skill)
              .children(
                h.div.children(h.b.children(skill), h.span.children(`${course}, ${due.toLowerCase()}`)),
                h.span.class("l-phone-review").children("Review")
              )
          )
        )
      ),
      h.div.class("l-phone-tabs").children(
        TABS.map((tab, i) =>
          h.span
            .key(tab)
            .attr("data-on", i === 0 ? "" : undefined)
            .children(h.span.class("l-phone-tab-dot"), tab)
        )
      )
    )
  )
