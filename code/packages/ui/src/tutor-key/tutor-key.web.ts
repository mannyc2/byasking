import { Announce, Dialog, Pressable, Row, SecretField, Stack } from "@tutor/design-system/web"
import type { Html } from "effect/ui/html"
import { ConfirmDialog } from "../confirm-dialog/confirm-dialog.view.ts"
import { DataList } from "../data-list/data-list.web.ts"
import { Panel } from "../panel/panel.web.ts"
import type { SignInSlot } from "../tokens/tokens.web.ts"
import {
  removeTutorKey,
  tutorKeyAction,
  tutorKeyDetail,
  type TutorKeyDialogOptions,
  tutorKeyField,
  tutorKeyIntro,
  tutorKeyStatus,
  tutorKeyTitle
} from "./tutor-key.logic.ts"
import { webKit } from "../kit/kit.web.ts"

const NewKey = <M>(h: Html.H<M>, o: TutorKeyDialogOptions<M>, signIn: SignInSlot<M> | undefined) => {
  const busy = o.state._tag === "Saving"
  return Dialog(
    h,
    {
      key: `${o.key}:new`,
      open: o.open === "key",
      title: `${o.lastFour === null ? "Add" : "Replace"} your Anthropic key`,
      description: tutorKeyIntro,
      locked: busy,
      onClose: o.onClose
    },
    Stack(h, { gap: 5 }).children(SecretField(h, tutorKeyField(o)), signIn?.notice),
    // Without a `cancel` focus starts in the field, which is what the dialog is for.
    [
      Pressable(h, { label: "Cancel", disabled: busy, onPress: o.onClose }).key("cancel"),
      signIn?.action ?? Pressable(h, tutorKeyAction(o)).key("save")
    ]
  )
}

export const TutorKey = <M>(h: Html.H<M>, o: TutorKeyDialogOptions<M>, signIn?: SignInSlot<M>) =>
  h.div.class("c-settings").children(
    o.lastFour === null
      ? Panel(h, { title: tutorKeyTitle, detail: tutorKeyDetail }, undefined, {
          actions: Pressable(h, { label: "Add key", icon: "plus", size: "small", onPress: o.onReplace })
        })
      : Panel(
          h,
          { title: tutorKeyTitle, detail: tutorKeyDetail, flush: true },
          DataList(h, { label: tutorKeyTitle }, [
            {
              key: "saved",
              title: `Ends in ${o.lastFour}`,
              act: Row(h, { gap: 2 }).children(
                Pressable(h, { label: "Replace", size: "small", onPress: o.onReplace }),
                Pressable(h, { label: "Remove", size: "small", onPress: o.onAskRemove })
              )
            }
          ])
        ),
    NewKey(h, o, signIn),
    ConfirmDialog(webKit(h), removeTutorKey(o)),
    Announce(h, { text: tutorKeyStatus(o) })
  )
