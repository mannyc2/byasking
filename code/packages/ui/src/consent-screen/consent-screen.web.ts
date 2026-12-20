import { Announce, Facts, Heading, Icon, Mark, Pressable, Row, Stack, Text } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import {
  badRequestNext,
  badRequestTitle,
  consentActions,
  consentLead,
  type ConsentScreenOptions,
  consentTitle,
  consentView,
  deniedWords,
  uncheckedApp,
  warningWords
} from "./consent-screen.logic.ts"

export const ConsentScreen = <M>(h: Html.H<M>, o: ConsentScreenOptions<M>) => {
  const view = consentView(o)
  if (view._tag === "BadRequest") {
    return Stack(h, { gap: 3 })
      .class("c-consent")
      .attr("role", "alert")
      .children(
        Heading(h, 1).children(badRequestTitle),
        Text(h).children(view.reason),
        Text(h, { tone: "quiet" }).children(badRequestNext)
      )
  }
  const { approve, deny } = consentActions(o)
  const denied = o.state._tag === "Denied"
  return Stack(h, { gap: 6 })
    .class("c-consent")
    .children(
      Heading(h, 1).children(consentTitle(o.request, view.clientHost)),
      Facts(h, { layout: "rows" }, [
        { label: "App", value: view.clientHost ?? uncheckedApp },
        { label: "Sends you back to", value: view.redirectHost }
      ]),
      Stack(h, { gap: 2 }).children(
        Text(h).children(consentLead(o.request)),
        h.ul
          .class("c-consent-scopes")
          .children(view.scopes.map((words) => h.li.key(words).children(Text(h).children(words))))
      ),
      view.warnings.map((warning) =>
        Row(h, { gap: 2, align: "start" })
          .key(warning)
          .children(
            Icon(h, { name: "notice" }),
            Text(h).children(Mark(h, { state: "attention" }).children(warningWords[warning]))
          )
      ),
      denied
        ? Text(h, { tone: "quiet" }).children(deniedWords)
        : Row(h, { gap: 3, wrap: true }).children(Pressable(h, deny), Pressable(h, approve)),
      Announce(h, { text: denied ? deniedWords : "" })
    )
}
