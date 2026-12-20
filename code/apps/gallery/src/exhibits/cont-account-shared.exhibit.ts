/** What the account exhibits share: the learner they show, and ways to move between states from a press. */
import type { RenderContext, VariantAxis } from "../core/exhibit.ts"

export const EMAIL = "ada@example.com"

/** A press that moves the exhibit to another of its states, in every frame. */
export const to = <M>(ctx: RenderContext<M>, state: string): M => ctx.onSync({ state })

/** A press that picks another option of one variant. */
export const pick = <M>(ctx: RenderContext<M>, key: string, value: string): M =>
  ctx.onSync({ variants: { ...ctx.variants, [key]: value } })

/** The option picked for `key`, as one of `options`. */
export const variantOf = <V extends string>(
  ctx: { readonly variants: Readonly<Record<string, string>> },
  key: string,
  options: ReadonlyArray<V>,
  fallback: V
): V => options.find((option) => option === ctx.variants[key]) ?? fallback

/** One variant axis from its options, the first the default. */
export const axis = (
  key: string,
  label: string,
  options: ReadonlyArray<readonly [value: string, label: string]>
): VariantAxis => ({
  key,
  label,
  defaultValue: options[0]?.[0] ?? "",
  options: options.map(([value, optionLabel]) => ({ value, label: optionLabel }))
})

export const surfaces = ["web-desktop", "web-phone", "ios"] as const
