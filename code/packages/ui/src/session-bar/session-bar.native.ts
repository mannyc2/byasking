import type { Native } from "@effect/ui-native"
import { grow, Heading, NavLink, Pressable, Row, stack, Text } from "@tutor/design-system/native"
import { Emblem } from "../emblem/emblem.native.ts"
import { SteerMenu } from "../steer-menu/steer-menu.view.ts"
import { StepDots } from "../step-dots/step-dots.native.ts"
import { TeacherMenu } from "../teacher-menu/teacher-menu.view.ts"
import { endButton, fullscreenLink, type SessionBarOptions } from "./session-bar.logic.ts"
import { nativeKit } from "../kit/kit.native.ts"

/** The navigation bar goes back, so there's no way out here. The beats go under the title. */
export const SessionBar = <M>(h: Native.Tags<M>, o: SessionBarOptions<M>) =>
  stack(h.view, { gap: 3 }).children(
    Row(h, { gap: 3 }).children(
      o.course !== undefined && Emblem(h, { title: o.course, size: "small" }),
      grow(stack(h.view, { gap: 0 })).children(
        Heading(h, 1, { role: "label" }).children(o.title),
        o.course !== undefined && Text(h, { role: "small", tone: "muted" }).children(o.course)
      ),
      Row(h, { gap: 2 }).children(
        o.fullscreenHref !== undefined && NavLink(h, fullscreenLink(o.fullscreenHref)),
        o.teacher !== undefined && TeacherMenu(nativeKit(h), o.teacher),
        o.steer !== undefined && SteerMenu(nativeKit(h), o.steer),
        o.onEnd !== undefined && Pressable(h, endButton(o.onEnd))
      )
    ),
    o.steps !== undefined && StepDots(h, o.steps)
  )
