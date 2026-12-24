import type { Native } from "@effect/ui-native"
import { Heading, Row, Span, Stack } from "@tutor/design-system/native"
import { color, soft } from "@tutor/design-system/native/theme"
import { radius, space } from "@tutor/design-system/tokens"
import { hasHead, type PanelOptions, type PanelSlots, type PanelTone } from "./panel.logic.ts"

const tones: Record<PanelTone, Native.ViewStyle> = {
  raised: { backgroundColor: color.surface, borderColor: color.line },
  well: { backgroundColor: color.sunken, borderColor: color.sunken },
  tint: { backgroundColor: soft.fill, borderColor: soft.fill }
}

/** The look alone, for a component that lays out its own rows. */
export const panelLook = (tone: PanelTone = "raised"): Native.ViewStyle => ({
  ...tones[tone],
  borderWidth: 1,
  borderRadius: radius[3],
  borderCurve: "continuous"
})

/** A list's box, and each row in it, ruled off from the one above. */
export const rowsLook: Native.ViewStyle = { ...panelLook(), overflow: "hidden" }
export const rowLook = (first: boolean): Native.ViewStyle => ({
  paddingHorizontal: space[4],
  paddingVertical: space[3],
  ...(first ? {} : { borderTopWidth: 1, borderTopColor: color.line })
})
/** The row itself, for a component that lays out what's in it. */
export const listRow = <M>(h: Native.Tags<M>, first: boolean) => h.view.style({ ...rowLook(first), gap: space[1] })

export const Panel = <M, R = never>(
  h: Native.Tags<M>,
  o: PanelOptions,
  content: Native.NoTextInput<M, R> | undefined,
  slots: PanelSlots<Native.NoTextInput<M, R>> = {}
) => {
  const pad = { paddingHorizontal: space[4] }
  return Stack(h, { gap: 4, align: "stretch" })
    .prop("accessibilityLabel", o.title === undefined ? o.label : undefined)
    .style({ ...panelLook(o.tone), paddingVertical: o.flush === true ? 0 : space[4], overflow: "hidden" })
    .children(
      hasHead(o, slots) &&
        Row(h, { gap: 3, align: "start" })
          .style({ ...pad, ...(o.flush === true ? { paddingTop: space[4] } : {}) })
          .children(
            slots.lead,
            h.view
              .style({
                flexGrow: 1,
                flexShrink: 1,
                // As tall as the tile before it, so one line sits at its middle and a third runs on below.
                ...(slots.lead === undefined ? {} : { minHeight: 44, justifyContent: "center" })
              })
              .children(
                o.title !== undefined && Heading(h, o.level ?? 2, { role: "subheading" }).children(o.title),
                o.detail !== undefined && Span(h, { role: "small", tone: "quiet" }).children(o.detail)
              ),
            slots.actions
          ),
      content !== undefined && h.view.style(o.flush === true ? {} : pad).children(content),
      slots.foot !== undefined && Row(h, { gap: 3, wrap: true }).style(pad).children(slots.foot)
    )
}
