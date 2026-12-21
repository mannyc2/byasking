/**
 * The landing page's own line drawings: the brand mark, and small 1.5 px icons for what the page lists. They're ink,
 * drawn with `currentColor`, so they take the text's colour in either theme and never carry a signal's hue.
 */
import type { Html } from "effect/ui/html"

/** Each icon as the parts of a 24 px drawing: paths, and circles as [cx, cy, r]. */
const ICONS = {
  stage: { d: ["M3.5 5.5h17v11h-17z", "M7 19.5h10", "M7 9.5h5", "M7 12.5h8"], c: [] },
  diagram: {
    d: ["M8.5 7h7", "M7 8.5l4 7", "M17 8.5l-4 7"],
    c: [
      [6, 7, 2.2],
      [18, 7, 2.2],
      [12, 17.5, 2.2]
    ]
  },
  morph: { d: ["M8 7l-4 5 4 5", "M16 7l4 5-4 5", "M13.5 5.5l-3 13"], c: [] },
  recall: {
    d: ["M3.5 5.5c3 8 7 11 17 12", "M3.5 19.5h17"],
    c: [
      [8.5, 12.6, 1.4],
      [14.5, 16, 1.4]
    ]
  },
  vault: { d: ["M4 5h16v14H4z", "M12 9.2v-1", "M12 15.8v-1", "M8.8 12h-1", "M16.2 12h-1"], c: [[12, 12, 2.6]] },
  globe: { d: ["M3.5 12h17", "M12 3.5c-3 3-3 14 0 17", "M12 3.5c3 3 3 14 0 17"], c: [[12, 12, 8.5]] },
  counts: { d: ["M5 19.5h14", "M7 16.5v-4", "M12 16.5v-9", "M17 16.5v-6"], c: [] },
  export: { d: ["M12 14.5V3.5", "M8 7.5l4-4 4 4", "M5 11.5v8h14v-8"], c: [] },
  check: { d: ["M5 12.5l4.5 4.5L19 7.5"], c: [] },
  key: { d: ["M11 12h9.5", "M17.5 12v3", "M20.5 12v2.5"], c: [[7, 12, 3.5]] }
} as const satisfies Record<
  string,
  { readonly d: ReadonlyArray<string>; readonly c: ReadonlyArray<readonly [number, number, number]> }
>

export type GlyphName = keyof typeof ICONS

/** A small line icon. It says nothing to a screen reader: the words beside it do. */
export const Glyph = <M>(h: Html.H<M>, name: GlyphName) =>
  h.svg
    .class("l-glyph")
    .attrs({ viewBox: "0 0 24 24", "aria-hidden": "true", "data-glyph": name })
    .children(
      ICONS[name].d.map((d, i) => h.path.key(`p${i}`).attr("d", d)),
      ICONS[name].c.map(([cx, cy, r], i) =>
        h.circle.key(`c${i}`).attrs({ cx: String(cx), cy: String(cy), r: String(r) })
      )
    )

/**
 * The tutor's mark: the Meno's square with the square on its diagonal set across it, the figure the whole page
 * starts from. The first square is ink; the diagonal's square carries the first link hue, as it does on the stage.
 */
export const BrandMark = <M>(h: Html.H<M>) =>
  h.svg
    .class("l-brand-mark")
    .attrs({ viewBox: "0 0 32 32", "aria-hidden": "true" })
    .children(
      h.rect.class("l-brand-first").attrs({ x: "4", y: "4", width: "24", height: "24", rx: "2" }),
      h.polygon.class("l-brand-tilted").attrs({ points: "16,4 28,16 16,28 4,16" }),
      h.path.class("l-brand-diagonal").attr("d", "M4 16 16 4")
    )
