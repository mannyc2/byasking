import * as IosUi from "@tutor/ui/native"
import { EmptyState, ErrorState, PageHeader, Section } from "@tutor/ui/web"
import { type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { composed, type Ui } from "../core/draw.ts"

/** What the section holds: its skills, that there are none, or why they didn't load. */
const content = ({ draw, Text }: Ui, ctx: Ctx) => {
  const cause = ctx.stateIn(["offline", "failed", "missing"])
  if (cause !== undefined) {
    return draw(ErrorState<Sync>, IosUi.ErrorState, {
      cause,
      what: cause === "missing" ? "this course" : "your skills",
      onRetry: ctx.to("usual"),
      ...(cause === "missing" ? { link: { label: "Your courses", href: "#courses" } } : {})
    })
  }
  if (ctx.state === "empty") {
    return draw(EmptyState<Sync>, IosUi.EmptyState, {
      title: "Nothing is due",
      body: "Your next review is on Thursday. Skills come back here when it's time to check them.",
      action: { label: "Practise anyway", onPress: ctx.to("usual") }
    })
  }
  return Text().children("Twelve skills, in the order they build on each other.")
}

export const pageExhibit = defineExhibit({
  id: "page",
  title: "Page parts",
  group: "Components",
  summary: "A screen's header and sections, and what a section says when it has nothing to show or couldn't load.",
  code: [
    'PageHeader(h, { title, description, back: { label: "Courses", href } }, actions)',
    'Section(h, { title: "Skills", link }, content)',
    'ErrorState(h, { cause: "offline", what: "your skills", onRetry })'
  ],
  states: {
    usual: ["Usual", "One primary button at most. iOS goes back from its own bar."],
    empty: ["Nothing here", "What will fill it, and one thing to do."],
    offline: ["Offline", "Says what didn't load, and why."],
    failed: ["Failed", "The rest of the page stays."],
    missing: ["Not there", "No Try again, since it would find the same nothing."]
  },
  defaultViewport: "desktop",
  ...composed((ui, ctx) => {
    const { draw, Pressable, Stack } = ui
    return Stack({ gap: 8 }).children(
      draw(
        PageHeader<Sync>,
        IosUi.PageHeader,
        {
          title: "Plato's Meno",
          description: "Whether virtue can be taught, and how anyone learns what they don't know.",
          back: { label: "Courses", href: "#courses" }
        },
        Pressable({ label: "Start a session", emphasis: "primary" })
      ),
      draw(
        Section<Sync>,
        IosUi.Section,
        { title: "Skills", link: { label: "See the map", href: "#map" } },
        content(ui, ctx)
      )
    )
  })
})
