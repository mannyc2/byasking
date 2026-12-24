/** The skills of a course on Meno, and their map, for every surface. */
import { Level } from "@tutor/domain"
import type * as logic from "../../src/dashboard.logic.ts"
import type { Sent } from "./hosts.ts"
import { now } from "./lesson.ts"

export const skill = (key: string, state: logic.SkillState, own = false): logic.MapSkill => ({
  key,
  name: key,
  href: `/skills/${key}`,
  state,
  level: Level.make(2),
  due: null,
  own
})

export const mapOptions = (o: Partial<logic.SkillMapOptions<Sent>> = {}): logic.SkillMapOptions<Sent> => ({
  key: "map",
  label: "The skills of Meno",
  layout: "graph",
  now,
  skills: [skill("Recollection", "due", true), skill("Virtue", "mastered"), skill("Knowledge", "locked")],
  edges: [{ from: "Virtue", to: "Knowledge" }],
  ...o
})
