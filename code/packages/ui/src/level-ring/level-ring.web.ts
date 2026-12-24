import { Icon } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { type LevelRingOptions, onCircle, type RingPart, ringParts, ringWords } from "./level-ring.logic.ts"

const CENTRE = 24
const RADIUS = 20.5

const round = (n: number) => n.toFixed(2)

const arc = ({ from, to }: RingPart): string => {
  const [x1, y1] = onCircle(CENTRE, RADIUS, from)
  const [x2, y2] = onCircle(CENTRE, RADIUS, to)
  return `M${round(x1)} ${round(y1)}A${RADIUS} ${RADIUS} 0 0 1 ${round(x2)} ${round(y2)}`
}

export const LevelRing = <M>(h: Html.H<M>, o: LevelRingOptions) =>
  h.span
    .class("c-ring")
    .attrs({
      "data-size": o.size ?? "regular",
      "data-locked": o.locked === true ? "" : undefined,
      role: "img",
      "aria-label": ringWords(o)
    })
    .children(
      h.svg.attr("viewBox", "0 0 48 48").children(
        ringParts(o).map((part) =>
          h.path
            .key(part.key)
            .class("c-ring-part")
            .attrs({
              d: arc(part),
              "data-filled": part.filled ? "" : undefined,
              "data-target": part.target && !part.filled ? "" : undefined
            })
        )
      ),
      h.span
        .class("c-ring-number")
        .children(o.locked === true ? Icon(h, { name: "lock", role: "small" }) : String(o.level))
    )
