import { stack, Text } from "@tutor/design-system/web"
import { Head } from "effect/ui"
import { Html, HtmlHead } from "effect/ui/html"
import { GalleryRoute } from "../core/routes.ts"
import { Controls, Sidebar } from "./Controls.ts"
import { GalleryLogic, placeOf } from "./Gallery.logic.ts"
import { Stage } from "./Stage.ts"

/** The gallery: the list of exhibits, the controls, and the picked one on stage. */
export const Gallery = Html.component(GalleryLogic).make({
  head: ({ model }) => [
    Head.title(`${placeOf(model.route).exhibit?.title ?? "Not found"} in the tutor gallery`),
    HtmlHead.lang("en")
  ],
  view: (h, model) => {
    const { exhibit, mode } = placeOf(model.route)
    return h.div
      .class("s-app")
      .attr("data-theme", model.theme)
      .children(
        Sidebar(h, model, mode, exhibit),
        stack(h.main.class("s-main"), { gap: 6 }).children(
          exhibit === undefined
            ? Text(h).children(
                "There is no such exhibit. ",
                h.a.attr("href", GalleryRoute.Home.href()).children("Open the first one")
              )
            : [Controls(h, model, mode, exhibit), Stage(h, model, mode, exhibit)]
        )
      )
  }
})
