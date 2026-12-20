import type { Native } from "@effect/ui-native"
import { Facts, Heading, Icon, Mark, Pressable, Row, Stack, Text } from "@tutor/design-system/native"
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
import { Status } from "../sign-in-form/status.native.ts"

export const ConsentScreen = <M>(h: Native.Tags<M>, o: ConsentScreenOptions<M>) => {
  const view = consentView(o)
  if (view._tag === "BadRequest") {
    return Stack(h, { gap: 3 }).children(
      Heading(h, 1).children(badRequestTitle),
      Text(h).children(view.reason),
      Text(h, { tone: "quiet" }).children(badRequestNext),
      Status(h, "consent:status", { text: `${badRequestTitle}. ${view.reason}` })
    )
  }
  const { approve, deny } = consentActions(o)
  const denied = o.state._tag === "Denied"
  return Stack(h, { gap: 6 }).children(
    Heading(h, 1).children(consentTitle(o.request, view.clientHost)),
    Facts(h, { layout: "rows" }, [
      { label: "App", value: view.clientHost ?? uncheckedApp },
      { label: "Sends you back to", value: view.redirectHost }
    ]),
    Stack(h, { gap: 2 }).children(
      Text(h).children(consentLead(o.request)),
      Stack(h, { gap: 1 })
        .prop("role", "list")
        .children(view.scopes.map((words) => Text(h).key(words).children(words)))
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
    Status(h, "consent:status", { text: denied ? deniedWords : "" })
  )
}
