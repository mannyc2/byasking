import type { Level } from "@tutor/domain"
import type { DateTime } from "effect"
import type { Fact } from "@tutor/design-system/options"
import type { ItemMenuOptions } from "../item-menu/item-menu.logic.ts"
import type { ProvenanceOptions } from "../provenance/provenance.logic.ts"
import type { StatOptions } from "../stat/stat.logic.ts"

/** What a session came to. A part with nothing in it is left out. */
export interface SessionSummaryContent {
  /** The skills worked on. */
  readonly covered: ReadonlyArray<string>
  /** The ones that didn't come easily. */
  readonly struggled: ReadonlyArray<string>
  /** Where the next session starts, in a sentence. */
  readonly next?: string | undefined
  readonly reviews: ReadonlyArray<{ readonly skill: string; readonly at: DateTime.DateTime }>
  readonly levels: ReadonlyArray<{ readonly skill: string; readonly from: Level; readonly to: Level }>
  readonly checks: number
  readonly minutes: number
}

/** `full` ends a session. `short` is a row on Today or in the history, and opens the full one. */
export type SessionSummaryOptions<M> = {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  readonly summary: SessionSummaryContent
  readonly made: ProvenanceOptions
  /** It's the tutor's account of the session, so it has the menu of one. */
  readonly menu?: Pick<ItemMenuOptions<M>, "open" | "onToggle" | "onPick"> | undefined
} & ({ readonly size: "full"; readonly onDone: M } | { readonly size: "short"; readonly href?: string | undefined })

/** "Recollection", "Recollection and Elenchus", "Recollection, Elenchus and Aporia". */
export const listed = (names: ReadonlyArray<string>): string =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`

export const summarySentence = ({ covered }: SessionSummaryContent): string =>
  covered.length === 0 ? "You stopped before the first check." : `You worked on ${listed(covered)}.`

const moved = (count: number, way: string) => `${count === 1 ? "1 level" : `${count} levels`} went ${way}`

/** How the levels moved, for a row with no room for meters. */
export const levelsSentence = ({ levels }: SessionSummaryContent): string | undefined => {
  const up = levels.filter(({ from, to }) => to > from).length
  const down = levels.filter(({ from, to }) => to < from).length
  const parts = [...(up > 0 ? [moved(up, "up")] : []), ...(down > 0 ? [moved(down, "down")] : [])]
  return parts.length === 0 ? undefined : `${listed(parts)}.`
}

export const summaryFacts = ({ checks, minutes }: SessionSummaryContent): ReadonlyArray<Fact<string>> => [
  { label: "Answers checked", value: String(checks) },
  { label: "Time", value: minutes === 1 ? "1 minute" : `${minutes} minutes` }
]

/** The same, and what was worked on, as numbers to read at a glance. */
export const summaryStats = ({ checks, covered, minutes }: SessionSummaryContent): ReadonlyArray<StatOptions> => [
  { value: String(minutes), label: minutes === 1 ? "minute" : "minutes" },
  { value: String(checks), label: checks === 1 ? "answer checked" : "answers checked" },
  { value: String(covered.length), label: covered.length === 1 ? "skill worked on" : "skills worked on" }
]

/** "Up from level 2 to level 3". */
export const moveWords = ({ from, to }: SessionSummaryContent["levels"][number]): string =>
  `${to > from ? "Up" : "Back"} from level ${from} to level ${to}`

export const summaryMenu = <M>({ key, menu }: SessionSummaryOptions<M>): ItemMenuOptions<M> | undefined =>
  menu === undefined ? undefined : { ...menu, key: `${key}:menu`, name: "this summary", made: "tutor" }

/** What each part of the full one is called. */
export const summaryTitles = {
  struggled: "What was hard",
  levels: "Levels that changed",
  next: "Next time",
  reviews: "Next reviews"
} as const
