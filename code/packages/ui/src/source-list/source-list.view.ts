import type { ScreenKit, ScreenLinkKit } from "../kit/kit.ts"
import {
  noSources,
  notSharedBadge,
  sourceActions,
  sourceDetail,
  sourceIcon,
  type SourceListOptions,
  sourceMeta,
  sourceMeter,
  sourceRetry,
  type SourceRow,
  SourceState
} from "./source-list.logic.ts"

/** A phone has no room for how it ended beside the words, so there it goes under them. */
const Source = <M>(Ui: ScreenKit<M>, list: string, source: SourceRow<M>) => {
  const { key, state, title } = source
  const web = Ui.surface === "web"
  const detail = sourceDetail(state)
  const actions = sourceActions(list, source)
  const retry = SourceState.is("Failed")(state) ? sourceRetry(source) : undefined
  const end = SourceState.is("NotShared")(state) ? Ui.Badge(notSharedBadge) : retry !== undefined && Ui.Pressable(retry)
  return {
    key,
    title,
    ...(detail !== undefined && { detail }),
    lead: Ui.Tile({ icon: sourceIcon(state), tone: "quiet" }),
    meta: Ui.Stack({ gap: 2 }).children(
      Ui.Meta(sourceMeta(source)),
      SourceState.is("Ingesting")(state) && Ui.Meter(sourceMeter(title, state)),
      !web && end !== false && Ui.Row().children(end)
    ),
    ...(web && end !== false && { ends: [end] }),
    ...(actions !== undefined && { act: Ui.Menu(actions) })
  }
}

export const SourceList = <M>(Ui: ScreenLinkKit<M>, o: SourceListOptions<M>) =>
  o.loading !== true && o.sources.length === 0
    ? Ui.EmptyState(noSources)
    : Ui.DataList(
        { label: "Sources", loading: o.loading === true },
        o.sources.map((source) => Source(Ui, o.key, source))
      )
