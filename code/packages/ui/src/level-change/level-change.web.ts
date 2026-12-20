import { Announce, Stack, stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { ItemMenu } from "../item-menu/item-menu.web.ts"
import { LevelMeter, MissingEvidence } from "../level/level.web.ts"
import { phrases } from "../stage/words.web.ts"
import {
  levelAnnouncement,
  type LevelChangeOptions,
  levelChangeMenu,
  levelSentence,
  newsMeter,
  type LevelNews
} from "./level-change.logic.ts"

const News = <M>(h: Html.H<M>, news: LevelNews, state: LevelChangeOptions<M>["state"]) =>
  stack(h.div.class("c-lvlchg"), { gap: 3 }).children(
    Text(h, { role: state === "shown" ? "body" : "small" }).children(phrases(h, levelSentence(news))),
    LevelMeter(h, newsMeter(news, state)),
    news.change === "refused" && state === "shown" && MissingEvidence(h, news.missing)
  )

export const LevelChange = <M>(h: Html.H<M>, o: LevelChangeOptions<M>) => {
  const menu = levelChangeMenu(o)
  const news = o.news === null ? undefined : News(h, o.news, o.state)
  return Stack(h)
    .key(o.key)
    .children(
      news !== undefined && (menu === undefined ? news : ItemMenu(h, menu, news)),
      Announce(h, { text: levelAnnouncement(o.news) })
    )
}
