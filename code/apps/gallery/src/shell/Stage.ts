import { Code, CodeLine, Heading, Pressable, Row, Span, Stack, stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { defaultState, defaultVariants, type ExhibitMeta, sourceOf, type SurfaceSource } from "../core/exhibit.ts"
import {
  type GalleryMode,
  MULTI_VIEWPORTS,
  type SurfaceId,
  SURFACES,
  type SurfaceSpec,
  type ViewportId,
  viewportById
} from "../core/surfaces.ts"
import { ExhibitFrame } from "./ExhibitFrame.ts"
import { frameConfig, type GalleryModel, GalleryMessage as Msg, type GalleryMessage } from "./Gallery.logic.ts"

type H = Html.H<GalleryMessage>

/** The web surface that a width stands for. */
const surfaceAt = (viewport: ViewportId): SurfaceId =>
  viewport === "phone" ? "web-phone" : viewport === "mcp" ? "mcp-inline" : "web-desktop"

const Inspector = (h: H, model: GalleryModel, exhibit: ExhibitMeta) => {
  const { height, label, width } = viewportById(model.viewport)
  return h.div.class("s-scroll").children(
    ExhibitFrame(h, {
      title: `${exhibit.title}, ${label}`,
      config: frameConfig(model, exhibit, surfaceAt(model.viewport)),
      width,
      height
    })
  )
}

/** Each state, then each variant that isn't the usual one, with nothing left over from the other views. */
const pagesOf = (exhibit: ExhibitMeta) => {
  const usual = defaultVariants(exhibit)
  const state = exhibit.variantState ?? defaultState(exhibit)
  return [
    ...exhibit.states.map(({ description, id, label }) => ({
      key: `state:${id}`,
      name: label,
      detail: description,
      shown: { state: id, variants: usual }
    })),
    ...exhibit.variants.flatMap(({ defaultValue, key, label, options }) =>
      options
        .filter(({ value }) => value !== defaultValue)
        .map((option) => ({
          key: `${key}:${option.value}`,
          name: option.label,
          detail: label,
          shown: { state, variants: { ...usual, [key]: option.value } }
        }))
    )
  ]
}

/** All on one page, or a page each for what covers the page it's on. */
const Variants = (h: H, model: GalleryModel, exhibit: ExhibitMeta) => {
  if (exhibit.coversPage !== true) {
    return ExhibitFrame(h, {
      title: `${exhibit.title}, every variant`,
      config: frameConfig(model, exhibit, "web-desktop", { matrix: true }),
      width: null,
      height: 1000
    })
  }
  const { height, width } = viewportById(exhibit.defaultViewport)
  return Row(h, { gap: 6, wrap: true, align: "start" }).children(
    pagesOf(exhibit).map(({ detail, key, name, shown }) =>
      Figure(
        h,
        { name, details: [detail] },
        ExhibitFrame(h, {
          title: `${exhibit.title}, ${name}`,
          config: frameConfig(model, exhibit, surfaceAt(exhibit.defaultViewport), shown),
          width,
          height,
          scale: VIEWPORT_SCALE,
          pinned: true
        })
      ).key(key)
    )
  )
}

/** A frame under two lines of caption, so that frames side by side start level. */
const Figure = (
  h: H,
  { details, host, name }: { readonly name: string; readonly host?: string; readonly details: ReadonlyArray<string> },
  frame: ReturnType<typeof ExhibitFrame<GalleryMessage>>
) =>
  stack(h.figure.class("s-figure"), { gap: 2 }).children(
    stack(h.figcaption, { gap: 0 }).children(
      Row(h, { gap: 2, align: "baseline" }).children(
        Span(h, { role: "label", nowrap: true }).children(name),
        host !== undefined && Span(h, { role: "small", tone: "muted", nowrap: true }).children(host)
      ),
      Row(h, { gap: 3 }).children(
        details.map((detail) => Span(h, { role: "small", tone: "muted", nowrap: true }).key(detail).children(detail))
      )
    ),
    frame
  )

/** All drawn at one scale, so the widths can be compared by eye. */
const VIEWPORT_SCALE = 0.5

const Viewports = (h: H, model: GalleryModel, exhibit: ExhibitMeta) =>
  Row(h, { gap: 6, wrap: true, align: "start" }).children(
    MULTI_VIEWPORTS.map((id) => {
      const { height, label, note, width } = viewportById(id)
      const frame = ExhibitFrame(h, {
        title: `${exhibit.title}, ${label}`,
        config: frameConfig(model, exhibit, surfaceAt(id)),
        width,
        height,
        scale: VIEWPORT_SCALE
      })
      return Figure(h, { name: label, details: [note] }, frame).key(id)
    })
  )

const sourceLabel = {
  live: "Live",
  native: "Live, drawn by a browser",
  mockup: "Mock-up"
} satisfies Record<SurfaceSource, string>

const SurfaceFigure = (h: H, model: GalleryModel, exhibit: ExhibitMeta, surface: SurfaceSpec, tall: number) =>
  Figure(
    h,
    { name: surface.name, host: surface.host, details: [surface.detail, sourceLabel[sourceOf(surface.id)]] },
    ExhibitFrame(h, {
      title: `${exhibit.title}, ${surface.name} on ${surface.host}`,
      config: frameConfig(model, exhibit, surface.id),
      width: surface.width,
      height: surface.height,
      scale: tall / surface.height
    })
  ).key(surface.id)

const TILE = 340
/** Two rows of tiles, with the second row's caption and the gap between them. */
const TALL = TILE * 2 + 72
const REPLY = 230

/** Every surface at one height, as the images of a post. */
const Tiles = (h: H, model: GalleryModel, exhibit: ExhibitMeta, surfaces: ReadonlyArray<SurfaceSpec>) =>
  Row(h, { gap: 5, wrap: true, align: "start" }).children(
    Row(h, { gap: 5, wrap: true, align: "start" })
      .class("s-tiles")
      .children(
        surfaces.filter(({ slot }) => slot === "tile").map((surface) => SurfaceFigure(h, model, exhibit, surface, TILE))
      ),
    surfaces.filter(({ slot }) => slot === "tall").map((surface) => SurfaceFigure(h, model, exhibit, surface, TALL))
  )

/** One state in the thread, small and not for pressing. */
const Reply = (
  h: H,
  model: GalleryModel,
  exhibit: ExhibitMeta,
  surfaces: ReadonlyArray<SurfaceSpec>,
  { description, id, label }: ExhibitMeta["states"][number]
) =>
  stack(h.li.class("s-post"), { gap: 3 })
    .key(id)
    .attr("aria-label", label)
    .children(
      Row(h, { gap: 3, justify: "between" }).children(
        Stack(h, { gap: 0 }).children(
          Span(h, { role: "label" }).children(label),
          Span(h, { role: "small", tone: "muted" }).children(description)
        ),
        Pressable(h, {
          label: "Try it",
          size: "small",
          pressed: id === model.state,
          onPress: Msg.PickedState({ state: id })
        }).attr("aria-label", `Try ${label}`)
      ),
      Row(h, { gap: 4, wrap: true, align: "start" }).children(
        surfaces.map((surface) =>
          h.div.key(surface.id).children(
            ExhibitFrame(h, {
              title: `${label}, ${surface.name} on ${surface.host}`,
              config: frameConfig(model, exhibit, surface.id, { state: id }),
              width: surface.width,
              height: surface.height,
              scale: REPLY / surface.height,
              pinned: true
            })
          )
        )
      )
    )

/** The exhibit on every surface it has, all following one another, then a thread with a post for each state. */
const Surfaces = (h: H, model: GalleryModel, exhibit: ExhibitMeta) => {
  const surfaces = SURFACES.filter(({ id }) => exhibit.surfaces.includes(id))
  return Stack(h, { gap: 8 }).children(
    Tiles(h, model, exhibit, surfaces),
    exhibit.states.length > 1 &&
      stack(h.section, { gap: 4 }).children(
        Heading(h, 2).children("Every state"),
        h.ol.class("s-thread").children(exhibit.states.map((state) => Reply(h, model, exhibit, surfaces, state)))
      )
  )
}

const views = { inspector: Inspector, variants: Variants, viewports: Viewports, surfaces: Surfaces }

/** The exhibit, seen the way its page says, and the code that makes it. */
export const Stage = (h: H, model: GalleryModel, mode: GalleryMode, exhibit: ExhibitMeta) =>
  Stack(h, { gap: 6 }).children(
    // Keyed, so that another exhibit or another way of looking starts with fresh frames.
    h.div.key(`${mode}:${exhibit.id}`).children(views[mode](h, model, exhibit)),
    exhibit.code !== undefined &&
      Stack(h, { gap: 2 }).children(
        Text(h, { role: "label" }).children("In code"),
        Code(h, `How to use ${exhibit.title}`).children(
          exhibit.code.map((line, index) =>
            CodeLine(h, { number: index + 1 })
              .key(String(index))
              .children(line)
          )
        )
      )
  )
