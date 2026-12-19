/** What just happened, with Undo. */
import { Schema, Stream } from "effect"
import { Subscription, UiSchema, View } from "effect/ui"
import { Html } from "effect/ui/html"
import { ToastData, ToastProvider } from "effect/ui/kit"
import { type ToastOptions, toastTime } from "../options/toast.ts"

/** Marks a toast the learner can go back from. The kit keeps it with the toast after the page has let go of it. */
const UNDO = "undo"

const FeedMessage = UiSchema.TaggedEnum({ Changed: {} })

/** Hands the page's one toast to the kit, which keeps its own list. The Model is the id it was last given. */
const ToastFeed = Html.component({
  name: "ToastFeed",
  props: Schema.Struct({ toast: Schema.NullOr(ToastData) }),
  model: Schema.NullOr(Schema.String),
  message: FeedMessage
}).make({
  init: () => null,
  update: {
    Changed: ($) => {
      const shown = $.model
      const { toast } = $.props
      const next = $.set(toast?.id ?? null)
      const alone =
        shown === null || shown === toast?.id ? next : next.send(ToastProvider, { _tag: "RequestedClose", id: shown })
      return toast === null ? alone : alone.send(ToastProvider, { _tag: "RequestedAdd", toast })
    }
  },
  subscriptions: ({ props: { toast } }) => [
    Subscription.make("toast", [toast?.id ?? "", toast?.title ?? "", toast?.description ?? ""], () =>
      Stream.succeed(FeedMessage.Changed())
    )
  ],
  view: () => View.text("")
})

/**
 * On the kit's ToastProvider. Its time stops while the learner points at it,
 * is inside it or is in another window, and focus goes back to the page when
 * it closes. It stays in front of an open dialog.
 */
export const Toast = <M>(h: Html.H<M>, o: ToastOptions<M>) =>
  ToastProvider(h, {
    props: { swipeDirections: ["down", "left"] },
    onEmit: { Dismissed: ({ id }) => (id === o.toast?.id ? o.onClose : undefined) },
    view: (toasts) =>
      h.div.children(
        ToastFeed(h, {
          props: {
            toast:
              o.toast === null
                ? null
                : {
                    id: o.toast.id,
                    title: o.toast.text,
                    timeout: toastTime(o.toast),
                    ...(o.toast.onUndo === undefined ? {} : { type: UNDO }),
                    ...(o.toast.detail === undefined ? {} : { description: o.toast.detail })
                  }
          }
        }),
        toasts
          .viewport(h.div.class("p-toasts"))
          .style({ "--above": `${o.above ?? 0}px` })
          .children(
            toasts.toasts.map((toast) =>
              toasts.root({ element: h.div.class("p-toast"), toast }).children(
                toasts
                  .content({ element: h.div.class("p-toast-words"), toast })
                  .children(
                    toasts.title({ element: h.span.class("p-toast-text"), toast }).children(toast.title),
                    toast.description !== undefined &&
                      toasts.description({ element: h.span, toast }).children(toast.description)
                  ),
                // Still drawn while the toast leaves: the kit takes focus back to the page from here.
                toast.type === UNDO &&
                  toasts
                    .action({
                      element: h.button
                        .class("p-toast-undo")
                        .on("click", () => (toast.id === o.toast?.id ? o.toast.onUndo : undefined)),
                      toast
                    })
                    .children("Undo")
              )
            )
          )
      )
  })
