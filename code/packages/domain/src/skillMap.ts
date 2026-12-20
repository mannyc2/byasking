import { Graph } from "effect"
import type { SkillSeed } from "./events.ts"
import type { SkillId } from "./ids.ts"

/**
 * Checks a course's skill map: unique ids, prerequisites inside the map and each named once, no cycles.
 * Returns the problems, empty when the map is fine.
 */
export const validateSkillMap = (skills: ReadonlyArray<SkillSeed>): ReadonlyArray<string> => {
  const problems: Array<string> = []
  if (skills.length === 0) problems.push("it has no skills")
  const ids = new Set<string>()
  for (const s of skills) {
    if (ids.has(s.id)) problems.push(`skill ${s.id} appears twice`)
    ids.add(s.id)
  }
  for (const s of skills) {
    const named = new Set<string>()
    for (const p of s.prerequisites) {
      if (named.has(p)) problems.push(`skill ${s.id} lists ${p} twice`)
      named.add(p)
      if (!ids.has(p)) problems.push(`skill ${s.id} needs ${p}, which isn't in the map`)
      if (p === s.id) problems.push(`skill ${s.id} needs itself`)
    }
  }
  if (problems.length === 0 && !Graph.isAcyclic(prerequisiteGraph(skills))) {
    problems.push("the prerequisites form a cycle")
  }
  return problems
}

/** Edges run from a prerequisite to the skill that needs it. */
const prerequisiteGraph = (skills: ReadonlyArray<SkillSeed>) =>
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
