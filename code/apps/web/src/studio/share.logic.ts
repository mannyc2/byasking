/**
 * What sharing a course needs and changes, apart from any screen: the owner's word on the rights to its texts before
 * it goes public, and what the new version changes since the one learners have. The owner never types that: it's worked
 * out from the map and the texts.
 */
import type { Visibility } from "@tutor/core/capabilities/catalogue"
import type { SourceView } from "@tutor/core/ports/CorpusSearch"
import type { Choice } from "@tutor/design-system/options"
import type { SkillSeed } from "@tutor/domain"
import { DateTime } from "effect"

export const visibilityChoices = [
  { value: "private", label: "Only you", icon: "lock" },
  { value: "link", label: "Anyone with the link", icon: "link" },
  { value: "public", label: "Everyone", detail: "Listed for anyone to find and start.", icon: "globe" }
] as const satisfies ReadonlyArray<Choice<Visibility>>

export const RIGHTS_WORDS = "I may share every text in this course"
/** Why a public course isn't shared yet. */
export const RIGHTS_MISSING = "Tick the box first. Everyone will be able to read the texts in it."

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

/** The longest summary the server keeps. */
const SUMMARY_LIMIT = 500

/** The changes as the summary people already on the course read, whole sentences only. */
export const summaryOf = (changes: ReadonlyArray<string>): string => {
  let summary = ""
  for (const change of changes) {
    const next = summary === "" ? change : `${summary} ${change}`
    if (next.length > SUMMARY_LIMIT) break
    summary = next
  }
  return summary
}

/** What the main button would do, or nothing while there's nothing to do. */
export const shareAction = (now: Visibility, picked: Visibility, changes: number): string | undefined => {
  if (picked !== now) return picked === "private" ? "Stop sharing" : "Share"
  return now !== "private" && changes > 0 ? "Share the changes" : undefined
}
