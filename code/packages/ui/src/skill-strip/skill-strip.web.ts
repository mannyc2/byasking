import type { Html } from "effect/ui/html"
import { type SkillStripOptions, stripFill, stripKey, stripWords } from "./skill-strip.logic.ts"

/** Screen readers hear the counts once, as a sentence. Each tile names its skill under the pointer. */
export const SkillStrip = <M>(h: Html.H<M>, { hideKey = false, label, skills }: SkillStripOptions) =>
  h.div
    .class("c-strip")
    .attrs({ role: "img", "aria-label": `${label}: ${stripWords(skills)}` })
    .children(
      h.span.class("c-strip-tiles").children(
        skills.map(({ key, name, state }) =>
          h.span
            .key(key)
            .class("c-strip-tile")
            .attrs({ "data-fill": stripFill(state), title: name })
        )
      ),
      !hideKey &&
        h.span.class("c-strip-key").children(
          stripKey(skills).map(({ count, fill, words }) =>
            h.span
              .key(fill)
              .class("c-strip-count")
              .children(
                h.span.class("c-strip-tile").attr("data-fill", fill),
                h.span.children(h.b.children(String(count)), ` ${words}`)
              )
          )
        )
    )
