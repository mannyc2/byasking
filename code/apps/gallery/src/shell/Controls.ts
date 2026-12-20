import { Heading, Pressable, Row, row, Span, Stack, stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import type { ExhibitMeta } from "../core/exhibit.ts"
import { hrefFor } from "../core/routes.ts"
import { CVD_MODES, CvdMode, type GalleryMode, VIEWPORTS } from "../core/surfaces.ts"
import { EXHIBIT_GROUPS, EXHIBITS, exhibitsByGroup } from "../exhibits/registry.ts"
import { type GalleryModel, GalleryMessage as Msg, type GalleryMessage } from "./Gallery.logic.ts"
import { Schema } from "effect"

type H = Html.H<GalleryMessage>

const MODES: ReadonlyArray<readonly [GalleryMode, string]> = [
  ["inspector", "Inspect"],
  ["variants", "Variants"],
  ["viewports", "Viewports"],
  ["surfaces", "Surfaces"]
]

const current = (is: boolean) => (is ? "page" : undefined)

/** The tutor's mark: a square, the square on its diagonal, and the diagonal. */
const BrandMark = (h: H) =>
  h.svg
    .class("s-brand-mark")
    .attrs({ viewBox: "0 0 32 32", "aria-hidden": "true" })
    .children(
      h.rect.class("s-brand-first").attrs({ x: "4", y: "4", width: "24", height: "24", rx: "2" }),
      h.polygon.class("s-brand-tilted").attr("points", "16,4 28,16 16,28 4,16"),
      h.path.class("s-brand-diagonal").attr("d", "M4 16 16 4")
    )

/** Every exhibit by group, and a box to find one. */
export const Sidebar = (h: H, model: GalleryModel, mode: GalleryMode, shown: ExhibitMeta | undefined) => {
  const groups = EXHIBIT_GROUPS.map((group) => ({ group, found: exhibitsByGroup(group, model.query) })).filter(
    ({ found }) => found.length > 0
  )
  return stack(h.aside.class("s-side"), { gap: 5 }).children(
    h.div
      .class("s-brand")
      .children(
        BrandMark(h),
        Span(h, { role: "label" }).children("Component gallery"),
        h.span.class("s-count").attr("aria-label", `${EXHIBITS.length} exhibits`).children(String(EXHIBITS.length))
      ),
    h.input
      .class("s-input")
      .attr("type", "search")
      .attr("aria-label", "Find an exhibit")
      .attr("placeholder", "Find an exhibit")
      .value(model.query)
      .on("input", ({ value }) => Msg.Searched({ query: value })),
    stack(h.nav.attr("aria-label", "Exhibits"), { gap: 3 }).children(
      groups.length === 0 && Text(h, { role: "small", tone: "muted" }).children("Nothing matches."),
      groups.map(({ found, group }) =>
        h.details
          .class("s-group")
          .key(group)
          .attr("open", "")
          .children(
            h.summary
              .class("s-group-head")
              .children(
                Span(h, { role: "small" }).children(group),
                Span(h, { role: "small", tone: "muted", numeric: true }).children(String(found.length))
              ),
            h.ul.class("s-list").children(
              found.map((exhibit) =>
                h.li.key(exhibit.id).children(
                  h.a
                    .attr("href", hrefFor(mode, exhibit.id))
                    .attr("aria-current", current(exhibit.id === shown?.id))
                    .children(exhibit.title)
                )
              )
            )
          )
      )
    )
  )
}

const Choice = (
  h: H,
  o: {
    readonly label: string
    readonly options: ReadonlyArray<{ readonly value: string; readonly label: string }>
    readonly picked: string
    readonly onPick: (value: string) => GalleryMessage
  }
) =>
  Row(h, { gap: 2, wrap: true })
    .attr("role", "group")
    .attr("aria-label", o.label)
    .children(
      Span(h, { role: "small", tone: "muted" }).class("s-choice-label").children(o.label),
      o.options.map(({ label, value }) =>
        Pressable(h, { label: label, size: "small", pressed: value === o.picked, onPress: o.onPick(value) }).key(value)
      )
    )

const toVision = Schema.decodeUnknownSync(CvdMode)

/** How every frame is seen: theme, colour vision, motion, and the names of a component's parts. */
const Seen = (h: H, model: GalleryModel) =>
  Row(h, { gap: 2, wrap: true }).children(
    Pressable(h, {
      label: "Dark",
      size: "small",
      pressed: model.theme === "dark",
      onPress: Msg.PickedTheme({ theme: model.theme === "dark" ? "light" : "dark" })
    }),
    Pressable(h, {
      label: "Reduced motion",
      size: "small",
      pressed: model.reducedMotion,
      onPress: Msg.ToggledMotion()
    }),
    Pressable(h, { label: "Show parts", size: "small", pressed: model.showParts, onPress: Msg.ToggledParts() }),
    h.select
      .class("s-input s-select")
      .attr("aria-label", "Colour vision")
      .value(model.cvd)
      .on("change", ({ value }) => Msg.PickedVision({ cvd: toVision(value) }))
      .children(CVD_MODES.map(({ id, label }) => h.option.key(id).attr("value", id).children(label)))
  )

/** The exhibit's name, the ways of looking at it, and what can be picked for it. */
export const Controls = (h: H, model: GalleryModel, mode: GalleryMode, exhibit: ExhibitMeta) => {
  const state = exhibit.states.find(({ id }) => id === model.state)
  return stack(h.header, { gap: 4 }).children(
    Stack(h, { gap: 1 }).children(
      Heading(h, 1).children(exhibit.title),
      Text(h, { tone: "quiet" }).children(exhibit.summary)
    ),
    Row(h, { gap: 4, justify: "between", wrap: true }).children(
      row(h.nav.class("s-tabs").attr("aria-label", "Ways of looking at it"), { gap: 4 }).children(
        MODES.map(([id, label]) =>
          h.a
            .key(id)
            .attr("href", hrefFor(id, exhibit.id))
            .attr("aria-current", current(id === mode))
            .children(label)
        )
      ),
      Seen(h, model)
    ),
    // The variant sheet shows them all at once, so there is nothing to pick.
    mode !== "variants" &&
      Stack(h, { gap: 2 })
        .class("s-controls")
        .children(
          exhibit.states.length > 1 &&
            Choice(h, {
              label: "State",
              options: exhibit.states.map(({ id, label }) => ({ value: id, label })),
              picked: model.state,
              onPick: (value) => Msg.PickedState({ state: value })
            }),
          exhibit.variants.map((axis) =>
            h.div.key(axis.key).children(
              Choice(h, {
                label: axis.label,
                options: axis.options,
                picked: model.variants[axis.key] ?? axis.defaultValue,
                onPick: (value) => Msg.PickedVariant({ key: axis.key, value })
              })
            )
          ),
          mode === "inspector" &&
            Choice(h, {
              label: "Width",
              options: VIEWPORTS.map(({ id, label }) => ({ value: id, label })),
              picked: model.viewport,
              onPick: (value) => {
                const picked = VIEWPORTS.find(({ id }) => id === value)
                return Msg.PickedViewport({ viewport: picked?.id ?? model.viewport })
              }
            }),
          state !== undefined && Text(h, { role: "small", tone: "muted" }).children(state.description)
        )
  )
}
