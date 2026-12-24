import type { Html } from "effect/ui/html"

/** The app's mark is the Meno's figure: a square, and the one on its diagonal, twice as large. */
export const BrandMark = <M>(h: Html.H<M>, { size = "regular" }: { readonly size?: "regular" | "large" } = {}) =>
  h.svg
    .class("c-brand")
    .attrs({ viewBox: "0 0 28 28", "aria-hidden": "true", "data-size": size })
    .children(
      h.rect.attrs({ width: "28", height: "28", rx: "8", fill: "currentColor" }),
      h.path.attrs({
        d: "M14 6.2l7.8 7.8-7.8 7.8-7.8-7.8z",
        fill: "none",
        stroke: "var(--n-on-action)",
        "stroke-width": "2",
        "stroke-linejoin": "round"
      }),
      h.path.attrs({ d: "M14 14V6.2L6.2 14z", fill: "var(--n-on-action)" })
    )
