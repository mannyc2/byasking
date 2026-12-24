import type { ScreenKit } from "../kit/kit.ts"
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

/** The app, and the tutor it's asking to join. */
const Joining = <M>(Ui: ScreenKit<M>) =>
  Ui.Row({ gap: 3, justify: "center" }).children(
    Ui.Tile({ icon: "device", size: "large", tone: "quiet" }),
    Ui.Icon({ name: "link", tone: "muted" }),
    Ui.BrandMark({ size: "large" })
  )

const BadRequest = <M>(Ui: ScreenKit<M>, reason: string) => {
  const next = Ui.look(Ui.Text({ tone: "quiet" }), { web: "c-auth-next", native: { textAlign: "center" } })
  const words = Ui.AuthCard(
    { icon: "notice", title: badRequestTitle, lead: reason },
    Ui.Stack().children(
      next.children(badRequestNext),
      Ui.surface === "native" && Ui.Announce({ key: "consent:status", text: `${badRequestTitle}. ${reason}` })
    )
  )
  return Ui.surface === "web" ? Ui.named(Ui.Block({ web: "c-auth-alert" }), "alert").children(words) : words
}

export const ConsentScreen = <M>(Ui: ScreenKit<M>, o: ConsentScreenOptions<M>) => {
  const view = consentView(o)
  if (view._tag === "BadRequest") return BadRequest(Ui, view.reason)
  const { approve, deny } = consentActions(o)
  const denied = o.state._tag === "Denied"
  const web = Ui.surface === "web"
  const who = Ui.Facts({ layout: "rows" }, [
    { label: "App", value: view.clientHost ?? uncheckedApp },
    { label: "Sends you back to", value: view.redirectHost }
  ])
  return Ui.AuthCard(
    { title: consentTitle(o.request, view.clientHost) },
    Ui.Stack({ gap: web ? 4 : 5 }).children(
      web ? Ui.Wrap("c-auth-well", who) : Ui.Panel({ label: "Who's asking", tone: "well" }, who),
      Ui.Stack({ gap: 2 }).children(Ui.Text().children(consentLead(o.request)), Ui.CheckList({ items: view.scopes })),
      view.warnings.map((warning) =>
        Ui.Row({ gap: 2, align: "start" })
          .key(warning)
          .children(
            Ui.Icon({ name: "notice" }),
            Ui.Text().children(Ui.Mark({ state: "attention" }).children(warningWords[warning]))
          )
      ),
      denied
        ? Ui.Text({ tone: "quiet" }).children(deniedWords)
        : Ui.Pair({ ...deny, size: "large" }, { ...approve, size: "large" }),
      Ui.Announce({ key: "consent:status", text: denied ? deniedWords : "" })
    ),
    { mark: Joining(Ui) }
  )
}
