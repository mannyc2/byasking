import { Schema } from "effect"
import type { Component } from "effect/ui"
import { Html } from "effect/ui/html"

/**
 * The same component, starting from a model the exhibit picks instead of its
 * own first one. It runs from there, so what an exhibit shows can be pressed.
 * Give it a `key` per state: a component that's already up keeps its model.
 */
export const startedFrom = <Name extends string, Props, Model, Msg, Events>(
  component: Pick<
    Component.Component<Name, Props, Model, Msg, Events>,
    "definition" | "props" | "model" | "message" | "events" | "update" | "subscriptions" | "view"
  >
) =>
  Html.component({
    name: component.definition.name,
    props: Schema.Struct({ from: component.model, props: component.props }),
    model: component.model,
    message: component.message,
    events: component.events
  }).make({
    init: ($) => $.props.from,
    update: ($, message) => {
      const next = component.update($.model, message, $.props.props)
      return $.set(next.model)
        .run(...next.commands)
        .emit(...next.events)
    },
    subscriptions: ({ model, props }) => component.subscriptions?.(model, props.props) ?? [],
    view: (h, model) => component.view(model, h.props.props)
  })
