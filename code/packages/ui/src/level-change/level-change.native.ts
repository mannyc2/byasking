import type { Native } from "@effect/ui-native"
import { Announce, Stack, stack, Text } from "@tutor/design-system/native"
import { keyed } from "../stage/keyed.native.ts"
import { ItemMenu } from "../item-menu/item-menu.native.ts"
import { LevelMeter, MissingEvidence } from "../level/level.native.ts"
import { phrases } from "../stage/words.native.ts"
import {
  levelAnnouncement,
  type LevelChangeOptions,
  levelChangeMenu,
  levelSentence,
  newsMeter,
  type LevelNews
} from "./level-change.logic.ts"

const News = <M>(h: Native.Tags<M>, news: LevelNews, state: LevelChangeOptions<M>["state"]) =>
  stack(h.view, { gap: state === "shown" ? 3 : 1 }).children(
    Text(h, { role: state === "shown" ? "body" : "small" }).children(phrases(h, levelSentence(news))),
    LevelMeter(h, newsMeter(news, state)),
    news.change === "refused" && state === "shown" && MissingEvidence(h, news.missing)
  )

export const LevelChange = <M>(h: Native.Tags<M>, o: LevelChangeOptions<M>) => {
  const menu = levelChangeMenu(o)
  const news = o.news === null ? undefined : News(h, o.news, o.state)
  return Stack(h)
    .key(o.key)
    .children(
      news !== undefined && (menu === undefined ? news : ItemMenu(h, menu, news)),
      keyed(`${o.key}:news`, Announce(h, { text: levelAnnouncement(o.news) }))
    )
}
