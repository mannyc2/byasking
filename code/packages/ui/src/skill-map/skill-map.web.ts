import {
  Graph,
  Icon,
  Mark,
  NavLink,
  Row,
  ScreenReaderOnly,
  Span,
  signal,
  Stack,
  stack,
  Text
} from "@tutor/design-system/web"
import type { Signal } from "@tutor/design-system/options"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Due } from "../due/due.web.ts"
import { ItemMenu } from "../item-menu/item-menu.web.ts"
import { LevelMeter } from "../level/level.web.ts"
import {
  type MapSkill,
  needsWords,
  outlineMarks,
  OWN_SKILL_WORDS,
  skillGraph,
  skillHref,
  type SkillMapOptions,
  skillMapModeWords,
  skillMenu,
  skillSignal,
  skillStateWords,
  stateMark
} from "./skill-map.logic.ts"

const marked = <M>(h: Html.H<M>, mark: Signal | undefined, content: View.Input<M, never>) =>
  mark === undefined ? content : Mark(h, mark).children(content)

const SkillName = <M>(h: Html.H<M>, o: SkillMapOptions<M>, skill: MapSkill) => {
  const href = skillHref(o.mode ?? "view", skill)
  return href === undefined
    ? Span(h, { role: "label", tone: skill.state === "locked" ? "muted" : "default" }).children(skill.name)
    : NavLink(h, { label: skill.name, href })
}

const StateLine = <M>(h: Html.H<M>, skill: MapSkill, mark: Signal | undefined) =>
  Row(h, { gap: 1 }).children(
    skill.state === "mastered" && Icon(h, { name: "check", role: "small" }),
    Span(h, { role: "small", tone: skill.state === "locked" ? "muted" : "quiet" }).children(
      marked(h, mark, skillStateWords(skill.state))
    ),
    skill.own === true && ScreenReaderOnly(h).children(`, ${OWN_SKILL_WORDS}`)
  )

/** The level and when it's next due, each in its own place. */
const Ends = <M>(h: Html.H<M>, o: SkillMapOptions<M>, skill: MapSkill) => [
  LevelMeter(h, {
    skill: skill.name,
    level: skill.level,
    ...(skill.target === undefined ? {} : { target: skill.target })
  }),
  Due(h, { at: skill.due, now: o.now })
]

const withMenu = <M>(h: Html.H<M>, o: SkillMapOptions<M>, skill: MapSkill, content: View.Content<M, never>) => {
  const menu = skillMenu(o, skill)
  return menu === undefined ? content : ItemMenu(h, menu, content)
}

const Card = <M>(h: Html.H<M>, o: SkillMapOptions<M>, skill: MapSkill) =>
  withMenu(
    h,
    o,
    skill,
    signal(stack(h.div.class("c-skill"), { gap: 2 }), skillSignal(skill))
      .attr("data-locked", skill.state === "locked" ? "" : undefined)
      .children(
        SkillName(h, o, skill),
        StateLine(h, skill, stateMark(skill)),
        Row(h, { gap: 3, wrap: true, justify: "between" }).children(Ends(h, o, skill))
      )
  )

const Outline = <M>(h: Html.H<M>, o: SkillMapOptions<M>) =>
  h.ol
    .class("c-skill-rows")
    .attr("aria-label", o.label)
    .children(
      o.skills.map((skill) => {
        const marks = outlineMarks(skill)
        const needs = needsWords(o, skill.key)
        return h.li
          .key(skill.key)
          .children(
            withMenu(
              h,
              o,
              skill,
              h.div
                .class("c-skill-row")
                .children(
                  Stack(h, { gap: 1 }).children(
                    marked(h, marks.name, SkillName(h, o, skill)),
                    needs !== undefined && Span(h, { role: "small", tone: "muted" }).children(needs),
                    StateLine(h, skill, marks.words)
                  ),
                  Stack(h, { gap: 1, align: "end" }).children(Ends(h, o, skill))
                )
            )
          )
      })
    )

/** The skills and their order: a graph on a wide window, rows on a phone. */
export const SkillMap = <M>(h: Html.H<M>, o: SkillMapOptions<M>) => {
  const mode = o.mode ?? "view"
  const words = skillMapModeWords(mode)
  return Stack(h, { gap: 4 })
    .attr("data-mode", mode)
    .children(
      words !== undefined && Text(h, { role: "small", tone: "quiet" }).children(words),
      o.layout === "outline"
        ? Outline(h, o)
        : Graph(h, skillGraph(o), (key) => {
            const skill = o.skills.find((s) => s.key === key)
            return skill === undefined ? Span(h).children(key) : Card(h, o, skill)
          }).class("c-skill-map")
    )
}
