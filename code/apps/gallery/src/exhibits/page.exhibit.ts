import * as Ios from "@tutor/design-system/native"
import { Pressable, Stack, Text } from "@tutor/design-system/web"
import type {
  EmptyStateOptions,
  ErrorStateOptions,
  LoadFailure,
  PageHeaderOptions,
  SectionOptions
} from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { EmptyState, ErrorState, PageHeader, Section } from "@tutor/ui/web"
import { defineExhibit, type RenderContext } from "../core/exhibit.ts"

const header: PageHeaderOptions = {
  title: "Plato's Meno",
  description: "Whether virtue can be taught, and how anyone learns what they don't know.",
  back: { label: "Courses", href: "#courses" }
}
const start = { label: "Start a session", emphasis: "primary" as const }
const section: SectionOptions = { title: "Skills", link: { label: "See the map", href: "#map" } }
const body = "Twelve skills, in the order they build on each other."

const empty = <M>(ctx: RenderContext<M>): EmptyStateOptions<M> => ({
  title: "Nothing is due",
  body: "Your next review is on Thursday. Skills come back here when it's time to check them.",
  action: { label: "Practise anyway", onPress: ctx.onSync({ state: "usual" }) }
})

const failures: ReadonlyArray<LoadFailure> = ["offline", "failed", "missing"]

const error = <M>(ctx: RenderContext<M>, cause: LoadFailure): ErrorStateOptions<M> => ({
  cause,
  what: cause === "missing" ? "this course" : "your skills",
  onRetry: ctx.onSync({ state: "usual" }),
  ...(cause === "missing" ? { link: { label: "Your courses", href: "#courses" } } : {})
})

const failureOf = <M>(ctx: RenderContext<M>) => failures.find((cause) => cause === ctx.state)

export const pageExhibit = defineExhibit({
  id: "page",
  title: "Page parts",
  group: "Components",
  kind: "component",
  summary: "A screen's header and sections, and what a section says when it has nothing to show or couldn't load.",
  code: [
    'PageHeader(h, { title, description, back: { label: "Courses", href } }, actions)',
    'Section(h, { title: "Skills", link }, content)',
    'ErrorState(h, { cause: "offline", what: "your skills", onRetry })'
  ],
  variants: [],
  states: [
    { id: "usual", label: "Usual", description: "One primary button at most. iOS goes back from its own bar." },
    { id: "empty", label: "Nothing here", description: "What will fill it, and one thing to do." },
    { id: "offline", label: "Offline", description: "Says what didn't load, and why." },
    { id: "failed", label: "Failed", description: "The rest of the page stays." },
    { id: "missing", label: "Not there", description: "No Try again, since it would find the same nothing." }
  ],
  surfaces: ["web-desktop", "mcp-inline", "web-phone", "ios"],
  defaultViewport: "desktop",
  renderWeb: (h, ctx) => {
    const cause = failureOf(ctx)
    return Stack(h, { gap: 8 }).children(
      PageHeader(h, header, Pressable(h, start)),
      Section(
        h,
        section,
        cause !== undefined
          ? ErrorState(h, error(ctx, cause))
          : ctx.state === "empty"
            ? EmptyState(h, empty(ctx))
            : Text(h).children(body)
      )
    )
  },
  renderNative: (h, ctx) => {
    const cause = failureOf(ctx)
    return Ios.Stack(h, { gap: 8 }).children(
      IosUi.PageHeader(h, header, Ios.Pressable(h, start)),
      IosUi.Section(
        h,
        section,
        cause !== undefined
          ? IosUi.ErrorState(h, error(ctx, cause))
          : ctx.state === "empty"
            ? IosUi.EmptyState(h, empty(ctx))
            : Ios.Text(h).children(body)
      )
    )
  }
})
