import { Icon, Mark, NavLink, ScreenReaderOnly, Span, signal, Stack, Text } from "@tutor/design-system/web"
import type { Signal } from "@tutor/design-system/options"
import type { View } from "effect/ui"
import type { Html } from "effect/ui/html"
import { Badge } from "../badge/badge.web.ts"
import { Due } from "../due/due.view.ts"
import { ItemMenu } from "../item-menu/item-menu.web.ts"
import { LevelRing } from "../level-ring/level-ring.web.ts"
import { type MapDrawing, mapDrawing } from "./skill-map.layout.web.ts"
import {
  cardBadge,
  editWords,
  focusedSkills,
  mapNote,
  type MapSkill,
  needsWords,
  outlineMarks,
  ownSkillWords,
  showsOrder,
  type SkillFocus,
  skillCounts,
  skillHref,
  type SkillMapOptions,
  skillMenu,
  skillSignal,
  skillStateShort,
  type TraceRole,
  traceRoles,
  traceWords
} from "./skill-map.logic.ts"
import { webKit } from "../kit/kit.web.ts"

const marked = <M>(h: Html.H<M>, mark: Signal | undefined, content: View.Input<M, never>) =>
  mark === undefined ? content : Mark(h, mark).children(content)

/** Its name: a way to its editor for the map's owner, a link to its page for a learner, or only words. */
const SkillName = <M>(h: Html.H<M>, o: SkillMapOptions<M>, skill: MapSkill) => {
  const { onEdit } = o
  if (onEdit !== undefined && o.mode === "editing") {
    return h.button
      .class("c-skill-edit")
      .attrs({ type: "button", "aria-label": editWords(skill.name) })
      .on("click", () => onEdit(skill.key))
      .children(skill.name)
  }
  const href = skillHref(o.mode ?? "view", skill)
  return href === undefined
    ? Span(h, { role: "label", tone: skill.state === "locked" ? "muted" : "default" }).children(skill.name)
    : NavLink(h, { label: skill.name, href })
}

/** The learner's own, said for screen readers, since the dashes only show it. */
const ownWords = <M>(h: Html.H<M>, o: SkillMapOptions<M>, skill: MapSkill) =>
  skill.own === true && ScreenReaderOnly(h).children(`, ${ownSkillWords(o)}`)

/** Its level in a ring, with a check once it's mastered and a lock while it can't be learned yet. */
const Medallion = <M>(h: Html.H<M>, skill: MapSkill, size: "small" | "regular") =>
  h.span.class("c-skill-medal").children(
    LevelRing(h, {
      skill: skill.name,
      level: skill.level,
      target: skill.target,
      size,
      locked: skill.state === "locked"
    }),
    skill.state === "mastered" && h.span.class("c-skill-check").children(Icon(h, { name: "check", role: "small" }))
  )

/** What leads a skill: the learner's level in it, or its place in the order for whoever is making the course. */
const Lead = <M>(h: Html.H<M>, o: SkillMapOptions<M>, skill: MapSkill, size: "small" | "regular") =>
  showsOrder(o)
    ? h.span.class("c-skill-order").children(String(o.skills.indexOf(skill) + 1))
    : Medallion(h, skill, size)

/** A state that needs a look or is settled wears a badge. The rest are quiet words. */
const State = <M>(h: Html.H<M>, skill: MapSkill, words: string) => {
  if (skill.state === "due") return Badge(h, { label: words, tone: "due" })
  if (skill.state === "mastered") return Badge(h, { label: words, tone: "done" })
  if (skill.state === "placing") return Badge(h, { label: words, tone: "action" })
  return Span(h, { role: "small", tone: "muted" }).children(words)
}

const withMenu = <M>(h: Html.H<M>, o: SkillMapOptions<M>, skill: MapSkill, content: View.Content<M, never>) => {
  const menu = skillMenu(o, skill)
  return menu === undefined ? content : ItemMenu(h, menu, content)
}

/** A mouse or a pen pointing at a card, or the keyboard on its link, traces its chain. A tap opens it instead. */
const Card = <M>(h: Html.H<M>, o: SkillMapOptions<M>, skill: MapSkill, role: TraceRole | undefined) => {
  const badge = cardBadge(o, skill)
  const needs = needsWords(o, skill.key)
  const card = signal(h.div.class("c-skill"), skillSignal(skill)).attrs({
    "data-locked": skill.state === "locked" ? "" : undefined,
    "data-trace": role,
    "data-next": o.next === skill.key ? "" : undefined
  })
  const trace = role === undefined ? undefined : o.trace
  const live =
    trace === undefined
      ? card
      : card
          .on("pointerenter", ({ pointerType }) => (pointerType === "touch" ? undefined : trace.onTrace(skill.key)))
          .on("pointerleave", ({ pointerType }) => (pointerType === "touch" ? undefined : trace.onTrace(null)))
          .on("focusin", () => trace.onTrace(skill.key))
          .on("focusout", ({ within }) => (within ? undefined : trace.onTrace(null)))
  return withMenu(
    h,
    o,
    skill,
    live.children(
      Lead(h, o, skill, "regular"),
      h.div
        .class("c-skill-words")
        .children(
          SkillName(h, o, skill),
          badge !== undefined && Badge(h, badge),
          needs !== undefined && ScreenReaderOnly(h).children(needs),
          ownWords(h, o, skill)
        )
    )
  )
}

const Outline = <M>(h: Html.H<M>, o: SkillMapOptions<M>) =>
  h.ol
    .class("c-rows c-skill-rows")
    .attr("aria-label", o.label)
    .children(
      focusedSkills(o).map((skill) => {
        const needs = needsWords(o, skill.key)
        return h.li.key(skill.key).children(
          withMenu(
            h,
            o,
            skill,
            h.div.class("c-skill-row").children(
              Lead(h, o, skill, "small"),
              Stack(h, { gap: 0 })
                .class("c-skill-words")
                .children(
                  marked(h, outlineMarks(skill).name, SkillName(h, o, skill)),
                  needs !== undefined && Span(h, { role: "small", tone: "muted" }).children(needs),
                  ownWords(h, o, skill)
                ),
              !showsOrder(o) &&
                h.div
                  .class("c-skill-ends")
                  .children(
                    State(h, skill, skillStateShort(skill.state)),
                    skill.state !== "due" && skill.due !== null && Due(webKit(h), { at: skill.due, now: o.now })
                  )
            )
          )
        )
      })
    )

/** The cards where effect-diagram put them, over the lines it ran between them. */
const Canvas = <M>(h: Html.H<M>, o: SkillMapOptions<M>, { height, lines, places, width }: MapDrawing) => {
  const traced = traceRoles(o)
  const focused = new Set(focusedSkills(o).map(({ key }) => key))
  const live = (o.mode ?? "view") === "view" && o.trace !== undefined
  const roleOf = (key: string): TraceRole | undefined =>
    traced.get(key) ?? (focused.has(key) ? (live ? "apart" : undefined) : "apart")
  const dimmed = (key: string) => (traced.size > 0 ? traced.get(key) === "apart" : !focused.has(key))
  const lit = (from: string, to: string) => traced.size > 0 && !dimmed(from) && !dimmed(to)
  return h.div.class("c-map-scroll").children(
    h.div
      .class("c-map-plane")
      .attrs({ role: "group", "aria-label": o.label })
      .style({ width: `${width}px`, height: `${height}px`, "--map-width": `${width}px` })
      .children(
        h.svg
          .class("c-map-lines")
          .attrs({ viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true" })
          .children(
            lines.map(({ from, head, line, to }) =>
              h.g
                .key(`${from}>${to}`)
                .class("c-map-line")
                .attrs({
                  "data-lit": lit(from, to) ? "" : undefined,
                  "data-dim": dimmed(from) || dimmed(to) ? "" : undefined
                })
                .children(h.path.attr("d", line), h.path.class("c-map-head").attr("d", head))
            )
          ),
        o.skills.map((skill) => {
          const place = places.get(skill.key)
          return (
            place !== undefined &&
            h.div
              .key(skill.key)
              .class("c-map-place")
              .attr("data-dim", dimmed(skill.key) ? "" : undefined)
              .style({
                left: `${place.x}px`,
                top: `${place.y}px`,
                width: `${place.width}px`,
                height: `${place.height}px`
              })
              .children(Card(h, o, skill, roleOf(skill.key)))
          )
        }),
        live && ScreenReaderOnly(h).attr("aria-live", "polite").children(traceWords(o))
      )
  )
}

/** What the rings and badges mean, how many skills are in each state, and a press to pick those out. */
const Key = <M>(h: Html.H<M>, skills: ReadonlyArray<MapSkill>, { on, onFocus }: SkillFocus<M>) =>
  h.div
    .class("c-map-key")
    .attrs({ role: "group", "aria-label": "Pick out skills" })
    .children(
      skillCounts(skills).map(({ count, group }) =>
        h.button
          .key(group)
          .class("c-map-state")
          .attrs({ type: "button", "aria-pressed": on === group ? "true" : "false" })
          .on("click", () => onFocus(on === group ? null : group))
          .children(h.span.class("c-map-swatch").attr("data-group", group), h.b.children(String(count)), ` ${group}`)
      )
    )

/**
 * The skills and their order, on one surface: the key and the page's own controls along its top, then the map, or rows
 * on a phone and for anyone who'd rather read.
 */
export const SkillMap = <M>(h: Html.H<M>, o: SkillMapOptions<M>, ...tools: ReadonlyArray<View.Content<M, never>>) => {
  const mode = o.mode ?? "view"
  const words = mapNote(o)
  const drawing =
    o.layout === "outline"
      ? undefined
      : mapDrawing(
          o.skills.map((skill) => ({
            key: skill.key,
            name: skill.name,
            badge: cardBadge(o, skill) !== undefined
          })),
          o.edges
        )
  const bar = o.focus !== undefined || tools.length > 0
  return h.div
    .class("c-map")
    .attrs({ "data-mode": mode, "data-layout": drawing === undefined ? "outline" : "graph" })
    .children(
      bar &&
        h.div
          .class("c-map-bar")
          .children(
            o.focus !== undefined && Key(h, o.skills, o.focus),
            tools.length > 0 && h.div.class("c-map-tools").children(tools)
          ),
      words !== undefined && Text(h, { role: "small", tone: "quiet" }).class("c-map-note").children(words),
      drawing === undefined ? Outline(h, o) : Canvas(h, o, drawing)
    )
}
