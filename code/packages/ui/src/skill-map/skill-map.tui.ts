import type { OpenTui } from "@effect/ui-opentui"
import type { Signal } from "@tutor/design-system/options"
import { Box, color, Graph, grow, hue, LinkBox, Mark, Row, Stack, Text, OWN_BORDER } from "@tutor/design-system/tui"
import { Due } from "../due/due.view.ts"
import { listRow } from "../page/page.tui.ts"
import { ItemMenu } from "../item-menu/item-menu.tui.ts"
import { LevelMeter } from "../level/level.tui.ts"
import {
  type MapSkill,
  needsWords,
  outlineMarks,
  skillGraph,
  skillHref,
  type SkillMapOptions,
  skillMapModeWords,
  skillMenu,
  skillSignal,
  skillStateWords,
  stateMark
} from "./skill-map.logic.ts"
import { tuiKit } from "../kit/kit.tui.ts"

/** The name, as a link while the map is only being looked at. */
const SkillName = <M>(h: OpenTui.Tags<M>, o: SkillMapOptions<M>, skill: MapSkill, mark?: Signal) => {
  const href = skillHref(o.mode ?? "view", skill)
  const words = Text(h, skill.state === "locked" ? { tone: "muted" } : { role: "label" }).children(
    mark === undefined ? skill.name : Mark(h, mark).children(skill.name)
  )
  return href === undefined
    ? h.box.style({ paddingX: 1 }).children(words)
    : LinkBox(h, { label: skill.name, href }, words)
}

const StateLine = <M>(h: OpenTui.Tags<M>, skill: MapSkill, mark: Signal | undefined) => {
  const words = skillStateWords(skill.state)
  return Text(h, { tone: skill.state === "locked" ? "muted" : "quiet" }).children(
    skill.state === "mastered" && mark === undefined && "✓ ",
    mark === undefined ? words : Mark(h, mark).children(words)
  )
}

const Level = <M>(h: OpenTui.Tags<M>, skill: MapSkill) =>
  LevelMeter(h, {
    skill: skill.name,
    level: skill.level,
    ...(skill.target === undefined ? {} : { target: skill.target })
  })

const withMenu = <M, R>(
  h: OpenTui.Tags<M>,
  o: SkillMapOptions<M>,
  skill: MapSkill,
  content: OpenTui.NoTextInput<M, R>
) => {
  const menu = skillMenu(o, skill)
  return menu === undefined ? content : ItemMenu(h, menu, content)
}

/** The card's form: the highlighter fills it, mastered doubles its line, and the learner's own is dashed. */
const cardLook = (skill: MapSkill) => {
  const drawn = skillSignal(skill)?.state
  if (drawn === "own") return { borderColor: hue.own.line, customBorderChars: OWN_BORDER }
  if (drawn === "agree") return { borderStyle: "double", borderColor: hue.agree.line } as const
  return {
    borderColor: skill.state === "locked" ? color.line : color.lineStrong,
    ...(drawn === "attention" ? { backgroundColor: hue.attention.fill } : {})
  }
}

const Card = <M>(h: OpenTui.Tags<M>, o: SkillMapOptions<M>, skill: MapSkill) =>
  withMenu(
    h,
    o,
    skill,
    Box(h, { surface: "surface", line: true })
      .style({ flexDirection: "column", paddingX: 0, flexShrink: 0, ...cardLook(skill) })
      .children(
        SkillName(h, o, skill),
        Stack(h)
          .style({ paddingX: 1 })
          .children(
            StateLine(h, skill, stateMark(skill)),
            Level(h, skill),
            Due(tuiKit(h), { at: skill.due, now: o.now })
          )
      )
  )

const Outline = <M>(h: OpenTui.Tags<M>, o: SkillMapOptions<M>) =>
  Stack(h)
    .attr("aria-label", o.label)
    .children(
      o.skills.map((skill) => {
        const marks = outlineMarks(skill)
        const needs = needsWords(o, skill.key)
        return listRow(h)
          .key(skill.key)
          .children(
            withMenu(
              h,
              o,
              skill,
              Row(h, { gap: 4, align: "start", justify: "between" }).children(
                grow(Stack(h)).children(
                  SkillName(h, o, skill, marks.name),
                  h.box
                    .style({ flexDirection: "column", paddingX: 1 })
                    .children(
                      needs !== undefined && Text(h, { tone: "muted" }).children(needs),
                      StateLine(h, skill, marks.words)
                    )
                ),
                Stack(h, { align: "end" })
                  .style({ flexShrink: 0 })
                  .children(Level(h, skill), Due(tuiKit(h), { at: skill.due, now: o.now }))
              )
            )
          )
      })
    )

/** The skills and their order: a graph in box-drawing characters, or rows. `columns` is the room the graph has. */
export const SkillMap = <M>(h: OpenTui.Tags<M>, o: SkillMapOptions<M> & { readonly columns?: number }) => {
  const words = skillMapModeWords(o.mode ?? "view")
  return Stack(h, { gap: 3 }).children(
    words !== undefined && Text(h, { tone: "quiet" }).children(words),
    o.layout === "outline"
      ? Outline(h, o)
      : Graph(h, { ...skillGraph(o), ...(o.columns === undefined ? {} : { columns: o.columns }) }, (key) => {
          const skill = o.skills.find((s) => s.key === key)
          return skill === undefined ? Text(h).children(key) : Card(h, o, skill)
        })
  )
}
