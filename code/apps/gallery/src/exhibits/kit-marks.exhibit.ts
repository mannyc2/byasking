import type { IconName } from "@tutor/design-system/options"
import type { BadgeOptions, EmblemOptions, TileOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { Avatar, Badge, BrandMark, Emblem, Tile } from "@tutor/ui/web"
import { axis, defineExhibit, type Sync, type WebTags } from "../core/define.ts"
import { composed } from "../core/draw.ts"

/** Titles that between them show every figure and every pigment. */
const titles = [
  "Plato's Meno",
  "Logic",
  "Geometry",
  "Effect TypeScript",
  "Linear algebra",
  "The French Revolution",
  "Music theory",
  "Probability"
]

export const emblemExhibit = defineExhibit({
  id: "emblem",
  title: "Emblem",
  group: "Components",
  summary: "A course's cover: a figure on a flat pigment, both picked by its title, so nobody has to choose a picture.",
  code: ['Emblem(h, { title: "Plato\'s Meno" })', 'Emblem(h, { title, size: "cover" })'],
  variants: [
    axis("size", "Size", {
      regular: "Regular, in a row",
      small: "Small, beside a line of text",
      large: "Large, in a header"
    })
  ],
  states: {
    one: ["One course", "The same title has the same cover everywhere it's drawn."],
    shelf: ["A shelf of them", "Neighbours differ in figure as well as in colour."]
  },
  defaultViewport: "tablet",
  ...composed(({ draw, Row }, ctx) => {
    const size = ctx.option("size", ["regular", "small", "large"])
    const shown = ctx.state === "one" ? titles.slice(0, 1) : titles
    return Row({ gap: 3, wrap: true }).children(
      shown.map((title) =>
        draw(
          (h: WebTags, options: EmblemOptions) => Emblem(h, options).key(title),
          (h, options) => h.view.key(title).children(IosUi.Emblem(h, options)),
          { title, size }
        )
      )
    )
  })
})

export const avatarExhibit = defineExhibit({
  id: "avatar",
  title: "Avatar",
  group: "Components",
  summary: "Who someone is, as their initials. Their name is always beside it, so screen readers skip it.",
  code: ['Avatar(h, { name: "Ada Lovelace" })'],
  variants: [axis("size", "Size", { regular: "Regular", small: "Small", large: "Large" })],
  states: {
    "two-names": ["Two names", "The first letters of the first and the last."],
    "one-name": ["One name", "Its one letter, as for the start of an email address."]
  },
  defaultViewport: "phone",
  ...composed(({ draw, Row, Span }, ctx) => {
    const name = ctx.state === "one-name" ? "learner" : "Ada Lovelace"
    return Row({ gap: 3 }).children(
      draw(Avatar<Sync>, IosUi.Avatar, { name, size: ctx.option("size", ["regular", "small", "large"]) }),
      Span({ role: "label" }).children(name)
    )
  })
})

const badges: Readonly<Record<string, BadgeOptions>> = {
  due: { label: "Due today", tone: "due" },
  done: { label: "Finished", tone: "done" },
  own: { label: "Your guess", tone: "own" },
  action: { label: "Up next", tone: "action" }
}

export const badgeExhibit = defineExhibit({
  id: "badge",
  title: "Badge",
  group: "Components",
  summary:
    "A state in a word or two. The words say it and the tone helps the eye find it, so none rests on its colour.",
  code: ['Badge(h, { label: "Due today", tone: "due" })', 'Badge(h, { label: "Link only", icon: "globe" })'],
  states: {
    neutral: ["Neutral", "Only a fact."],
    due: ["Due", "Asks for a look. It brings its own clock."],
    done: ["Done", "Settled, with a check."],
    own: ["The learner's own", "Dashed and never filled, as everything of theirs is."],
    action: ["Action", "Where the learner is now."]
  },
  defaultViewport: "phone",
  ...composed(({ draw, Row }, { state }) =>
    Row({ gap: 2 }).children(draw(Badge<Sync>, IosUi.Badge, badges[state] ?? { label: "Link only", icon: "globe" }))
  )
})

const icons = ["device", "globe", "pin", "settings"] as const satisfies ReadonlyArray<IconName>

export const tileExhibit = defineExhibit({
  id: "tile",
  title: "Tile",
  group: "Components",
  summary: "An icon with a place of its own, for something with no picture: a setting, a file, what a panel is about.",
  code: ['Tile(h, { icon: "device" })', 'Tile(h, { icon: "note", tone: "quiet" })', "BrandMark(h)"],
  variants: [
    axis("size", "Size", { regular: "Regular", large: "Large" }),
    axis("tone", "Tone", {
      tint: "Tint, to lead a heading",
      quiet: "Quiet, in a list",
      solid: "Solid, on a tinted panel"
    })
  ],
  states: {
    icons: ["Icons", "The words beside it say what it is, so screen readers skip it."],
    brand: ["The app's mark", "BrandMark: the Meno's square, and the one on its diagonal."]
  },
  defaultViewport: "phone",
  ...composed(({ draw, Row, Stack }, ctx) => {
    const size = ctx.option("size", ["regular", "large"])
    const tone = ctx.option("tone", ["tint", "quiet", "solid"])
    if (ctx.state === "brand") {
      return Stack({ gap: 3 }).children(draw(BrandMark<Sync>, IosUi.BrandMark, { size }))
    }
    return Row({ gap: 3 }).children(
      icons.map((icon) =>
        draw(
          (h: WebTags, options: TileOptions) => Tile(h, options).key(icon),
          (h, options) => h.view.key(icon).children(IosUi.Tile(h, options)),
          { icon, size, tone }
        )
      )
    )
  })
})
