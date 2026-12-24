import type { Native } from "@effect/ui-native"
import { Link as KitLink } from "@effect/ui-native/kit/Link"
import { Heading, Stack, Text } from "@tutor/design-system/native"
import { pressedStyle } from "@tutor/design-system/native/theme"
import { space } from "@tutor/design-system/tokens"
import { Emblem } from "../emblem/emblem.native.ts"
import { Meta } from "../meta/meta.native.ts"
import { panelLook } from "../panel/panel.native.ts"
import { type CourseCardOptions, courseMeta, openName } from "./course-card.logic.ts"

/** A tile wears its cover across the top, a row has it at the start. All of it opens the course. */
export const CourseCard = <M>(h: Native.Tags<M>, o: CourseCardOptions) => {
  const tile = o.layout === "tile"
  return KitLink(h, { href: o.href, props: { pressedStyle } })
    .props({ accessible: true, accessibilityLabel: openName(o), accessibilityHint: o.description })
    .style({
      ...panelLook(),
      overflow: "hidden",
      ...(tile ? {} : { flexDirection: "row", alignItems: "flex-start", gap: space[4], padding: space[4] })
    })
    .children(
      Emblem(h, { title: o.title, size: tile ? "cover" : "regular" }),
      Stack(h, { gap: 3 })
        .style({ flexShrink: 1, ...(tile ? { padding: space[5] } : { flexGrow: 1 }) })
        .children(
          Stack(h, { gap: 1 }).children(
            Heading(h, 3).children(o.title),
            Text(h, { role: "small", tone: "quiet" }).children(o.description),
            o.progress !== undefined && Text(h, { role: "small" }).children(o.progress)
          ),
          Meta(h, courseMeta(o))
        )
    )
}
