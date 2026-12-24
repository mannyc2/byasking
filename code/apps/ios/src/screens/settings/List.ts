/**
 * Settings as iOS lists them: rounded groups of rows, each a symbol, a name,
 * what it's set to, and a chevron to its own screen. Sign out sits apart at
 * the foot, as it does in the system's own settings.
 */
import type { Native } from "@effect/ui-native"
import { Pressable, SFSymbol } from "@effect/ui-native/kit"
import { Stack, Text } from "@tutor/design-system/native"
import { color, kitHelper, pressedStyle, soft, textStyle } from "@tutor/design-system/native/theme"
import { radius, space } from "@tutor/design-system/tokens"
import type { SettingsTab } from "../../routes.ts"
import { GROUPS, type SectionItem } from "./common.ts"

export type ListOptions<M> = {
  /** What some rows are set to, said after their name: the email on Profile, the time on Notifications. */
  readonly details: Partial<Record<SettingsTab, string>>
  readonly onPick: (tab: SettingsTab) => M
  readonly onSignOut: M
  /** While signing out, the row says so and can't be pressed again. */
  readonly signingOut: boolean
}

const groupStyle: Native.ViewStyle = {
  backgroundColor: color.surface,
  borderRadius: radius[3],
  borderCurve: "continuous",
  borderWidth: 1,
  borderColor: color.line,
  overflow: "hidden"
}

const rowStyle: Native.ViewStyle = {
  flexDirection: "row",
  alignItems: "center",
  gap: space[3],
  minHeight: 52,
  paddingVertical: space[2],
  paddingHorizontal: space[4]
}

const Glyph = <M>(h: Native.H<M>, item: SectionItem) =>
  h.view
    .props({ accessibilityElementsHidden: true })
    .style({
      width: 32,
      height: 32,
      borderRadius: 9,
      borderCurve: "continuous",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: soft.fill
    })
    .children(
      SFSymbol(h, {
        props: {
          name: item.symbol,
          size: 17,
          weight: "regular",
          tint: soft.text
        }
      })
    )

const ItemRow = <M>(h: Native.H<M>, o: ListOptions<M>, item: SectionItem, first: boolean) => {
  const detail = o.details[item.tab]
  return Pressable(h, { onPress: o.onPick(item.tab), props: { pressedStyle } })
    .key(item.tab)
    .props({
      role: "button",
      accessible: true,
      accessibilityLabel: item.label,
      accessibilityHint: `Opens ${item.label.toLowerCase()}`,
      ...(detail === undefined ? {} : { accessibilityValue: { text: detail } })
    })
    .style(first ? rowStyle : { ...rowStyle, borderTopWidth: 1, borderTopColor: color.line })
    .children(
      Glyph(h, item),
      h.text
        .style({ ...textStyle.label, flex: 1, color: color.text })
        .prop("numberOfLines", 1)
        .children(item.label),
      detail !== undefined &&
        h.text
          .style({ ...textStyle.small, color: color.textMuted, flexShrink: 1 })
          .prop("numberOfLines", 1)
          .children(detail),
      SFSymbol(h, { props: { name: "chevron.right", size: 13, weight: "semibold", tint: color.textMuted } })
    )
}

const Group = <M>(h: Native.H<M>, o: ListOptions<M>, title: string, items: ReadonlyArray<SectionItem>) =>
  Stack(h, { gap: 2 })
    .key(title)
    .props({ role: "list", accessibilityLabel: title })
    .children(
      Text(h, { role: "label", tone: "quiet" }).style({ paddingHorizontal: space[4] }).children(title),
      h.view.style(groupStyle).children(items.map((item, index) => ItemRow(h, o, item, index === 0)))
    )

const SignOutRow = <M>(h: Native.H<M>, o: ListOptions<M>) => {
  const label = o.signingOut ? "Signing out" : "Sign out"
  return h.view.style(groupStyle).children(
    Pressable(h, { onPress: o.onSignOut, props: { disabled: o.signingOut, pressedStyle } })
      .props({
        role: "button",
        accessible: true,
        accessibilityLabel: label,
        accessibilityState: { disabled: o.signingOut }
      })
      .style({ ...rowStyle, justifyContent: "center" })
      .children(h.text.style({ ...textStyle.label, color: color.text }).children(label))
  )
}

export const SettingsList = <M>(tags: Native.Tags<M>, o: ListOptions<M>) => {
  const h = kitHelper(tags)
  return Stack(h, { gap: 6 }).children(
    GROUPS.map(({ items, title }) => Group(h, o, title, items)),
    SignOutRow(h, o)
  )
}
