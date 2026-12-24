import { space } from "@tutor/design-system/tokens"
import type { ScreenKit } from "../kit/kit.ts"
import {
  levelAnnouncement,
  type LevelChangeOptions,
  levelChangeMenu,
  type LevelNews,
  levelSentence,
  newsRing
} from "./level-change.logic.ts"

const News = <M>(Ui: ScreenKit<M>, news: LevelNews, state: LevelChangeOptions<M>["state"]) => {
  const shown = state === "shown"
  const root =
    Ui.surface === "web"
      ? Ui.Block({ web: "c-lvlchg", attrs: { "data-state": state } })
      : Ui.look(Ui.Row({ gap: 3 }), shown ? { panel: "tint", native: { padding: space[3] } } : {})
  return root.children(
    Ui.LevelRing(newsRing(news, state)),
    Ui.look(Ui.Stack({ gap: 1 }), { native: { flexShrink: 1 } }).children(
      Ui.Text({ role: shown ? "label" : "small" }).children(Ui.phrases(levelSentence(news))),
      news.change === "refused" && shown && Ui.MissingEvidence(news.missing)
    )
  )
}

export const LevelChange = <M>(Ui: ScreenKit<M>, o: LevelChangeOptions<M>) => {
  const menu = levelChangeMenu(o)
  const news = o.news === null ? undefined : News(Ui, o.news, o.state)
  return Ui.Stack()
    .key(o.key)
    .children(
      news !== undefined && (menu === undefined ? news : Ui.ItemMenu(menu, news)),
      Ui.Announce({ key: `${o.key}:news`, text: levelAnnouncement(o.news) })
    )
}
