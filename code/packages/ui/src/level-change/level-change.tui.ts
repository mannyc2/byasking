import type { OpenTui } from "@effect/ui-opentui"
import { Stack, Text } from "@tutor/design-system/tui"
import { ItemMenu } from "../item-menu/item-menu.tui.ts"
import { LevelMeter, MissingEvidence } from "../level/level.tui.ts"
import { phrases } from "../stage/words.tui.ts"
import {
  type LevelChangeOptions,
  levelChangeMenu,
  type LevelNews,
  levelSentence,
  newsMeter
} from "./level-change.logic.ts"

const News = <M>(h: OpenTui.Tags<M>, news: LevelNews, state: LevelChangeOptions<M>["state"]) =>
  Stack(h, { gap: state === "shown" ? 3 : 0 }).children(
    Text(h).children(phrases(h, levelSentence(news))),
    LevelMeter(h, newsMeter(news, state)),
    news.change === "refused" && state === "shown" && MissingEvidence(h, news.missing)
  )

export const LevelChange = <M>(h: OpenTui.Tags<M>, o: LevelChangeOptions<M>) => {
  const menu = levelChangeMenu(o)
  const news = o.news === null ? undefined : News(h, o.news, o.state)
  return Stack(h)
    .key(o.key)
    .style({ flexShrink: 0 })
    .children(news !== undefined && (menu === undefined ? news : ItemMenu(h, menu, news)))
}
