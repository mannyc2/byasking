import { SkillId, type SkillSeed } from "@tutor/domain"
import { describe, expect, it } from "vitest"
import {
  applyChanges,
  canBuildOn,
  type Change,
  changesInWords,
  draftChanges,
  draftPlaces,
  type Outcome,
  slugFor,
  splitChanges,
  touchedSkills
} from "../src/studio/mapEdits.logic.ts"

const id = (skill: string) => SkillId.make(skill)
const seed = (skill: string, name: string, prerequisites: ReadonlyArray<string> = []): SkillSeed => ({
  id: id(skill),
  name,
  prerequisites: prerequisites.map(id)
})

/** Counting, then adding, then adding in columns: each needs the one before. Tally needs nothing. */
const sums = [seed("count", "Counting"), seed("add", "Adding", ["count"]), seed("columns", "Columns", ["add"])]
const free = [...sums, seed("tally", "Tally")]

const changesOf = (outcome: Outcome): ReadonlyArray<Change> => {
  if (outcome._tag === "Refused") throw new Error(outcome.reason)
  return outcome.changes
}

const draft = (name: string, needs: ReadonlyArray<string> = [], after?: string | null) => ({
  name,
  needs: needs.map(id),
  after: after === undefined || after === null ? after : id(after)
})

describe("the skill map's rules", () => {
  it("offers to build only on skills that don't already build on this one, so no loop can be asked for", () => {
    expect(canBuildOn(free, "add").map((s) => s.id)).toEqual(["count", "tally"])
    expect(canBuildOn(free, "count").map((s) => s.id)).toEqual(["tally"])
    expect(canBuildOn(free, null)).toEqual(free)
  })

  it("names a new skill's id from its name, unlike any id taken", () => {
    expect(slugFor("Truth tables!", new Set())).toBe("truth-tables")
    expect(slugFor("Truth tables", new Set(["truth-tables"]))).toBe("truth-tables-2")
    expect(slugFor("∑∑", new Set())).toBe("skill")
  })

  it("adds a skill last, or straight after the one picked, and refuses one with no name", () => {
    expect(changesOf(draftChanges(free, null, draft("  Carrying ", ["add"])))).toEqual([
      { _tag: "AddSkill", skillId: "carrying", name: "Carrying", prerequisites: ["add"], after: null }
    ])
    const placed = changesOf(draftChanges(free, null, draft("Carrying", ["add"], "add")))
    expect(applyChanges(free, placed).map((s) => s.id)).toEqual(["count", "add", "carrying", "columns", "tally"])
    expect(draftChanges(free, null, draft("   "))._tag).toBe("Refused")
  })

  it("sends only what changed about a skill, and nothing when nothing did", () => {
    expect(changesOf(draftChanges(free, id("add"), draft("Adding", ["count"])))).toEqual([])
    expect(changesOf(draftChanges(free, id("add"), draft("Sums", ["count"]))).map((c) => c._tag)).toEqual([
      "RenameSkill"
    ])
    const all = changesOf(draftChanges(free, id("tally"), draft("Tallying", ["count"], "count")))
    expect(all.map((c) => c._tag)).toEqual(["RenameSkill", "UpdatePrerequisites", "ReorderSkills"])
    expect(applyChanges(free, all)).toEqual([
      seed("count", "Counting"),
      seed("tally", "Tallying", ["count"]),
      seed("add", "Adding", ["count"]),
      seed("columns", "Columns", ["add"])
    ])
  })

  it("offers only the places that keep every need first", () => {
    const places = (skill: string, needs: ReadonlyArray<string>) =>
      draftPlaces(free, id(skill), { needs: needs.map(id), after: undefined })
    // Adding stands between what it needs and what needs it.
    expect(places("add", ["count"]).places.map((p) => p.after)).toEqual(["count"])
    expect(places("tally", []).places.map((p) => p.after)).toEqual([null, "count", "add", "columns"])
    expect(places("tally", ["add"]).places.map((p) => p.after)).toEqual(["add", "columns"])
    // A place picked before the needs changed no longer fits, so it falls back to where the skill stands.
    expect(draftPlaces(free, id("tally"), { needs: [id("add")], after: null }).at).toBe("columns")
  })

  it("splits a skill: the first part keeps its needs, the second needs the first, and dependents need the second", () => {
    const split = changesOf(splitChanges(sums, id("add"), "Adding units", "Adding tens"))
    expect(split.map((edit) => edit._tag)).toEqual(["SplitSkill", "UpdatePrerequisites", "UpdatePrerequisites"])
    expect(applyChanges(sums, split)).toEqual([
      seed("count", "Counting"),
      seed("adding-units", "Adding units", ["count"]),
      seed("adding-tens", "Adding tens", ["adding-units"]),
      seed("columns", "Columns", ["adding-tens"])
    ])
    expect(splitChanges(sums, id("add"), "Same", "Same")._tag).toBe("Refused")
  })

  it("leaves the map alone for a change the server would refuse, such as a skill added after one that isn't there", () => {
    const refused: ReadonlyArray<Change> = [
      { _tag: "AddSkill", skillId: id("carry"), name: "Carrying", prerequisites: [], after: id("nowhere") },
      { _tag: "UpdatePrerequisites", skillId: id("count"), prerequisites: [id("columns")] }
    ]
    for (const change of refused) expect(applyChanges(sums, [change])).toEqual(sums)
  })

  it("puts changes in words, naming the skills that earlier ones add, and marks the skills they touch", () => {
    const changes: ReadonlyArray<Change> = [
      { _tag: "AddSkill", skillId: id("carry"), name: "Carrying", prerequisites: [id("add")], after: null },
      { _tag: "UpdatePrerequisites", skillId: id("columns"), prerequisites: [id("add"), id("carry")] },
      { _tag: "RenameSkill", skillId: id("count"), name: "Counting on" }
    ]
    expect(changesInWords(sums, changes)).toEqual([
      "Add Carrying, building on Adding",
      "Build Columns on Adding and Carrying",
      "Rename Counting to Counting on"
    ])
    expect([...touchedSkills(sums, applyChanges(sums, changes))].sort()).toEqual(["carry", "columns", "count"])
  })
})
