/**
 * What sharing a course needs and changes, apart from any screen: the owner's word on the rights to its texts before
 * it goes public, and what the new version changes since the one learners have.
 */
import type { Visibility } from "@tutor/core/capabilities/catalogue"
import type { SourceView } from "@tutor/core/ports/CorpusSearch"
import type { SkillSeed } from "@tutor/domain"
import { DateTime } from "effect"

export const visibilityChoices: ReadonlyArray<{
  readonly value: Visibility
  readonly label: string
  readonly detail: string
}> = [
  { value: "private", label: "Private", detail: "Only you can open it." },
  { value: "link", label: "Link only", detail: "Anyone with the link can learn from it. It isn't listed." },
  { value: "public", label: "Public", detail: "Listed for anyone to find and start." }
]

/** Why sharing can't go ahead as picked, or null when it can. Nothing is sent while there is a reason. */
export const publishRefusal = (visibility: Visibility | null, rightsConfirmed: boolean): string | null => {
  if (visibility === null) return "Pick who can open it first."
  if (visibility === "public" && !rightsConfirmed) {
    return "Tick the box to say you may share every text in this course. A public course is listed for anyone to read."
  }
  return null
}

const quoted = (name: string) => `"${name}"`

/** What the course's map changes since the version shared last, a sentence each. */
export const skillChanges = (
  before: ReadonlyArray<SkillSeed>,
  after: ReadonlyArray<SkillSeed>
): ReadonlyArray<string> => {
  const was = new Map<string, SkillSeed>(before.map((s) => [s.id, s]))
  const now = new Map<string, SkillSeed>(after.map((s) => [s.id, s]))
  const nameOf = (id: string) => quoted(now.get(id)?.name ?? was.get(id)?.name ?? id)
  const added = after.filter((s) => !was.has(s.id)).map((s) => `Adds ${quoted(s.name)}.`)
  const removed = before.filter((s) => !now.has(s.id)).map((s) => `Removes ${quoted(s.name)}.`)
  const renamed = after.flatMap((s) => {
    const old = was.get(s.id)
    return old === undefined || old.name === s.name ? [] : [`Renames ${quoted(old.name)} to ${quoted(s.name)}.`]
  })
  const needs = after.flatMap((s) => {
    const old = was.get(s.id)
    if (old === undefined) return []
    const gained = s.prerequisites.filter((p) => !old.prerequisites.includes(p))
    const lost = old.prerequisites.filter((p) => !s.prerequisites.includes(p) && now.has(p))
    return [
      ...gained.map((p) => `${quoted(s.name)} now needs ${nameOf(p)}.`),
      ...lost.map((p) => `${quoted(s.name)} no longer needs ${nameOf(p)}.`)
    ]
  })
  return [...added, ...removed, ...renamed, ...needs]
}

/** The texts added since a time: every one, when the course was never shared. */
export const sourcesSince = (sources: ReadonlyArray<SourceView>, since: DateTime.Utc | null): ReadonlyArray<string> =>
  sources
    .filter(({ createdAt }) => since === null || DateTime.isGreaterThan(createdAt, since))
    .map(({ title }) => `Adds the text ${quoted(title)}.`)

/** When a version was last shared, from the catalogue's list of versions. */
export const lastShared = (
  versions: ReadonlyArray<{ readonly publishedAt: DateTime.Utc | null }>
): DateTime.Utc | null =>
  versions.reduce<DateTime.Utc | null>(
    (latest, { publishedAt }) =>
      publishedAt === null || (latest !== null && !DateTime.isGreaterThan(publishedAt, latest)) ? latest : publishedAt,
    null
  )

/** The full address of a shared course, from the page's own origin. */
export const shareUrl = (origin: string, path: string): string => new URL(path, origin).href
