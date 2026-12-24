import type { AnswerBarOptions } from "@tutor/ui/logic"
import * as IosUi from "@tutor/ui/native"
import { AnswerBar } from "@tutor/ui/web"
import { type Ctx, defineExhibit, type Sync } from "../core/define.ts"
import { drawn } from "../core/draw.ts"

const answer = "He would defend the third premise because recognition needs a mark."
const placeholder = "Press a premise, or type your answer"

const bar = (ctx: Ctx): AnswerBarOptions<Sync> => ({
  key: ctx.key("answer"),
  label: "Your answer",
  placeholder,
  value: ["typing", "sending", "failed"].includes(ctx.state) ? answer : "",
  selection:
    ctx.state === "pressed"
      ? { text: "If you do not, you cannot recognise it when you find it.", onClear: ctx.to("waiting") }
      : undefined,
  sending: ctx.state === "sending",
  error: ctx.state === "failed" ? "That didn't send. Check your connection and try again." : undefined,
  onUpdate: (value) => ctx.to(value.trim() === "" ? "waiting" : "typing"),
  onSubmit: ctx.to("sending")
})

export const answerBarExhibit = defineExhibit({
  id: "answer-bar",
  title: "AnswerBar",
  group: "Session",
  summary: "Where the learner types. It only waits: what they send joins the stage.",
  code: [
    'AnswerBar(h, { key, label: "Your answer", value, placeholder, selection, sending, error, onUpdate, onSubmit })'
  ],
  states: {
    waiting: ["Waiting", "Nothing to send yet, so Send is plain."],
    typing: ["Typing", "Send turns ink. Return sends too."],
    pressed: ["Pressed a part", "A part of the stage is an answer by itself, or goes with words."],
    sending: ["Sending", "The field stays open for what's next."],
    failed: ["Not sent", "The words are still there to send again."]
  },
  defaultViewport: "tablet",
  ...drawn(AnswerBar<Sync>, IosUi.AnswerBar, bar),
  renderTerminal: (h, ctx) => {
    const { error, label, selection, value } = bar(ctx)
    return h.div
      .class("g-tui-body")
      .children(
        h.div.class("g-tui-line g-tui-muted").children(label),
        selection !== undefined && h.div.class("g-tui-line g-tui-own").children(`own  ${selection.text}`),
        h.div
          .class("g-tui-prompt")
          .children(
            h.span.class("g-tui-bold").children("> "),
            h.span.children(value === "" ? placeholder : value),
            h.span.class("g-tui-cursor").children(" ")
          ),
        error !== undefined && h.div.class("g-tui-line").children(error),
        h.div
          .class("g-tui-footer")
          .children(value === "" ? "type to answer   :harder   esc back" : "enter send   esc clear")
      )
  }
})
