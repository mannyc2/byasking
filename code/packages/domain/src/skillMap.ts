import { Graph } from "effect"
import type { SkillSeed } from "./events.ts"
import type { SkillId } from "./ids.ts"

/**
 * Checks a course's skill map (settled 2026-12-16, question 16): unique ids, prerequisites inside the map, no cycles.
 * Returns the problems, empty when the map is fine.
 */
export const validateSkillMap = (skills: ReadonlyArray<SkillSeed>): ReadonlyArray<string> => {
  const problems: Array<string> = []
  if (skills.length === 0) problems.push("The skill map is empty. Fix: give at least one skill.")
  const ids = new Set<string>()
  for (const s of skills) {
    if (ids.has(s.id)) problems.push(`Skill ${s.id} appears twice. Fix: give each skill its own id.`)
    ids.add(s.id)
  }
  for (const s of skills) {
    for (const p of s.prerequisites) {
      if (!ids.has(p)) problems.push(`Skill ${s.id} needs ${p}, which isn't in this course. Fix: add ${p} or drop it.`)
      if (p === s.id) problems.push(`Skill ${s.id} lists itself as a prerequisite. Fix: remove it.`)
    }
  }
  if (problems.length === 0 && !Graph.isAcyclic(prerequisiteGraph(skills))) {
    problems.push("The prerequisites form a cycle. Fix: make sure no skill depends, through others, on itself.")
  }
  return problems
}

/** Edges run from a prerequisite to the skill that needs it. */
export const prerequisiteGraph = (skills: ReadonlyArray<SkillSeed>) =>
  Graph.directed<SkillId, void>((g) => {
    const index = new Map<string, number>()
    for (const s of skills) index.set(s.id, Graph.addNode(g, s.id))
    for (const s of skills) {
      for (const p of s.prerequisites) {
        const from = index.get(p)
        const to = index.get(s.id)
        if (from !== undefined && to !== undefined && from !== to) Graph.addEdge(g, from, to, undefined)
      }
    }
  })

/** Skills in an order where every prerequisite comes first. Assumes a validated map. */
export const inPrerequisiteOrder = (skills: ReadonlyArray<SkillSeed>): ReadonlyArray<SkillId> =>
  Array.from(Graph.values(Graph.topo(prerequisiteGraph(skills))))

/** Level at which a prerequisite counts as ready to build on. */
export const READY_LEVEL = 3
