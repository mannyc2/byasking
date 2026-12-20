import type { Native } from "@effect/ui-native"
import { Link as KitLink } from "@effect/ui-native/kit/Link"
import { Graph, Icon, Mark, NavLink, Row, Stack, Text } from "@tutor/design-system/native"
import { color, hue, pressedStyle } from "@tutor/design-system/native/theme"
import type { Signal } from "@tutor/design-system/options"
import { layout, radius, space } from "@tutor/design-system/tokens"
import { Due } from "../due/due.native.ts"
import { ItemMenu } from "../item-menu/item-menu.native.ts"
import { LevelMeter } from "../level/level.native.ts"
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

/** The name, as a link while the map is only being looked at. A mark on it goes on its words. */
const SkillName = <M>(h: Native.Tags<M>, o: SkillMapOptions<M>, skill: MapSkill, mark?: Signal) => {
  const href = skillHref(o.mode ?? "view", skill)
  const words = Text(h, { role: "label", tone: skill.state === "locked" ? "muted" : "default" }).children(
    mark === undefined ? skill.name : Mark(h, mark).children(skill.name)
  )
  if (href === undefined) return words
  return mark === undefined
    ? NavLink(h, { label: skill.name, href })
    : KitLink(h, { href, props: { pressedStyle } })
        .props({ accessible: true, accessibilityLabel: skill.name })
        .style({ alignSelf: "flex-start", minHeight: layout.touchTarget, justifyContent: "center" })
        .children(words)
}

/** VoiceOver reads the line as one, so it says what the dashed outline means. */
const StateLine = <M>(h: Native.Tags<M>, skill: MapSkill, mark: Signal | undefined) =>
  Row(h, { gap: 1 })
    .props({
      accessible: true,
      accessibilityLabel: [skillStateWords(skill.state), skill.own === true ? OWN_SKILL_WORDS : undefined]
        .filter((part) => part !== undefined)
        .join(", ")
    })
    .children(
      skill.state === "mastered" && Icon(h, { name: "check", role: "small" }),
      Text(h, { role: "small", tone: skill.state === "locked" ? "muted" : "quiet" }).children(
        mark === undefined ? skillStateWords(skill.state) : Mark(h, mark).children(skillStateWords(skill.state))
      )
    )

const Ends = <M>(h: Native.Tags<M>, o: SkillMapOptions<M>, skill: MapSkill) => [
  LevelMeter(h, {
    skill: skill.name,
    level: skill.level,
    ...(skill.target === undefined ? {} : { target: skill.target })
  }),
  Due(h, { at: skill.due, now: o.now })
]

const withMenu = <M, R>(
  h: Native.Tags<M>,
  o: SkillMapOptions<M>,
  skill: MapSkill,
  content: Native.NoTextInput<M, R>
) => {
  const menu = skillMenu(o, skill)
  return menu === undefined ? content : ItemMenu(h, menu, content)
}

/** The card's form: the highlighter fills it, mastered rings it, and the learner's own is dashed and never filled. */
const cardLook = (skill: MapSkill): Native.ViewStyle => {
  const drawn = skillSignal(skill)?.state
  if (drawn === "own") return { borderWidth: 2, borderStyle: "dashed", borderColor: hue.own.line }
  if (drawn === "agree") return { borderWidth: 2, borderColor: hue.agree.line }
  return {
    borderWidth: 1,
    borderColor: skill.state === "locked" ? color.line : color.lineStrong,
    ...(drawn === "attention" ? { backgroundColor: hue.attention.fill } : {})
  }
}

const Card = <M>(h: Native.Tags<M>, o: SkillMapOptions<M>, skill: MapSkill) =>
  withMenu(
    h,
    o,
    skill,
    Stack(h, { gap: 2 })
      .style({ padding: space[3], borderRadius: radius[2], backgroundColor: color.surface, ...cardLook(skill) })
      .children(
        SkillName(h, o, skill),
        StateLine(h, skill, stateMark(skill)),
        Row(h, { gap: 3, wrap: true, justify: "between" }).children(Ends(h, o, skill))
      )
  )

const Outline = <M>(h: Native.Tags<M>, o: SkillMapOptions<M>) =>
  h.view
    .props({ role: "list", accessibilityLabel: o.label })
    .style({ borderBottomWidth: 1, borderBottomColor: color.line })
    .children(
      o.skills.map((skill) => {
        const marks = outlineMarks(skill)
        const needs = needsWords(o, skill.key)
        return h.view
          .key(skill.key)
          .style({ borderTopWidth: 1, borderTopColor: color.line, paddingVertical: space[3] })
          .children(
            withMenu(
              h,
              o,
              skill,
              Row(h, { gap: 4, justify: "between", wrap: true }).children(
                Stack(h, { gap: 1 })
                  .style({ flexShrink: 1 })
                  .children(
                    SkillName(h, o, skill, marks.name),
                    needs !== undefined && Text(h, { role: "small", tone: "muted" }).children(needs),
                    StateLine(h, skill, marks.words)
                  ),
                Stack(h, { gap: 1, align: "end" }).children(Ends(h, o, skill))
              )
            )
          )
      })
    )

/** The skills and their order: a graph on an iPad, rows on a phone. */
export const SkillMap = <M>(h: Native.Tags<M>, o: SkillMapOptions<M>) => {
  const words = skillMapModeWords(o.mode ?? "view")
  return Stack(h, { gap: 4 }).children(
    words !== undefined && Text(h, { role: "small", tone: "quiet" }).children(words),
    o.layout === "outline"
      ? Outline(h, o)
      : Graph(h, skillGraph(o), (key) => {
          const skill = o.skills.find((s) => s.key === key)
          return skill === undefined ? Text(h).children(key) : Card(h, o, skill)
        })
  )
}
