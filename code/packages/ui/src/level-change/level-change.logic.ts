import type { Level } from "@tutor/domain"
import { type Phrase, captionText } from "../caption/caption.logic.ts"
import type { ItemMenuOptions } from "../item-menu/item-menu.logic.ts"
import type { LevelRingOptions } from "../level-ring/level-ring.logic.ts"
import { type LevelMeterOptions, type MissingEvidenceOptions, missingWords } from "../level/level.logic.ts"

export type LevelNews = { readonly skill: string; readonly from: Level } & (
  | { readonly change: "raised" | "lowered"; readonly to: Level }
  /** The tutor asked for the next level and the evidence isn't there yet. */
  | { readonly change: "refused"; readonly missing: MissingEvidenceOptions }
)

/** A level that moved, or didn't, said once above the caption. */
export interface LevelChangeOptions<M> {
  /** Stable, and unique in the component that draws it. */
  readonly key: string
  /** `null` while there's no news. Draw it then too, so it's there to be announced. */
  readonly news: LevelNews | null
  /** `settled` is one line, for the beats after it. */
  readonly state: "shown" | "settled"
  /** The level is the tutor's own judgement, so it has the menu of one. */
  readonly menu?: Pick<ItemMenuOptions<M>, "open" | "onToggle" | "onPick"> | undefined
}

/** Only a raise takes a signal. Going down is said as plainly as anything else. */
export const levelSentence = (news: LevelNews): ReadonlyArray<Phrase> => {
  switch (news.change) {
    case "raised":
      return [`${news.skill} went up to `, { text: `level ${news.to}`, signal: { state: "agree" } }, "."]
    case "lowered":
      return [`${news.skill} went back to level ${news.to}.`]
    case "refused":
      return [`${news.skill} isn't at level ${news.missing.to} yet.`]
  }
}

export const newsMeter = (news: LevelNews, state: LevelChangeOptions<unknown>["state"]): LevelMeterOptions => ({
  skill: news.skill,
  level: news.change === "refused" ? news.from : news.to,
  size: state === "shown" ? "full" : "inline",
  ...(news.change === "refused" ? { target: news.missing.to } : {})
})

/** The level it's at now, with the one that was asked for marked when it was refused. */
export const newsRing = (news: LevelNews, state: LevelChangeOptions<unknown>["state"]): LevelRingOptions => ({
  skill: news.skill,
  level: news.change === "refused" ? news.from : news.to,
  size: state === "shown" ? "regular" : "small",
  target: news.change === "refused" ? news.missing.to : undefined
})

export const levelChangeMenu = <M>({ key, menu, news }: LevelChangeOptions<M>): ItemMenuOptions<M> | undefined =>
  menu === undefined || news === null
    ? undefined
    : { ...menu, key: `${key}:menu`, name: `the level of ${news.skill}`, made: "tutor" }

/** What a screen reader hears. It stays the same while the news settles, so it isn't read twice. */
export const levelAnnouncement = (news: LevelNews | null): string => {
  if (news === null) return ""
  const said = captionText({ says: levelSentence(news) })
  return news.change === "refused" ? `${said} ${missingWords(news.missing)}` : said
}
