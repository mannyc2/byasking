import { Pressable } from "@tutor/design-system/web"
import { Effect } from "effect"
import { Component, Mount } from "effect/ui"
import type { Html } from "effect/ui/html"
import { webKit } from "../kit/kit.web.ts"
import type { ConnectAgentOptions } from "./connect-agent.logic.ts"
import * as views from "./connect-agent.view.ts"

/**
 * What to do next takes focus as it arrives, since what had focus left with
 * the waiting controls. Focus that is somewhere, such as on Close as the
 * dialog opens, stays there.
 */
const TakeFocus = Mount.make("ConnectAgent.TakeFocus", {}, (node: HTMLElement) =>
  Effect.sync(() => {
    const active = node.ownerDocument.activeElement
    if (active === null || active === node.ownerDocument.body || active === node.closest("[role='dialog']")) {
      node.focus()
    }
    return Component.noop
  })
)

export const ConnectAgent = <M>(h: Html.H<M>, o: ConnectAgentOptions<M>) =>
  views.ConnectAgent(webKit(h), o, (action, key) => Pressable(h, action).key(key).onMount(TakeFocus()))
