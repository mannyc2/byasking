/**
 * React Native styles as CSS, for drawing iOS views in a browser. Yoga's
 * layout follows flexbox, so most names carry over and only their values
 * change. A name this doesn't know throws, so a preview is never quietly
 * missing something.
 */
import { Predicate } from "effect"

const unsupported = (name: string, value: unknown) =>
  new Error(`The iOS preview can't draw ${name}: ${JSON.stringify(value)}. Add it to nativeStyle.ts.`)

/** A colour that iOS picks by theme becomes one the browser picks by theme. */
export const colorFromNative = (name: string, value: unknown): string => {
  if (typeof value === "string") return value
  const pair = Predicate.hasProperty(value, "dynamic") ? value.dynamic : undefined
  if (
    Predicate.hasProperty(pair, "light") &&
    Predicate.hasProperty(pair, "dark") &&
    typeof pair.light === "string" &&
    typeof pair.dark === "string"
  ) {
    return `light-dark(${pair.light}, ${pair.dark})`
  }
  throw unsupported(name, value)
}

const length = (name: string, value: unknown): string => {
  if (typeof value === "number") return `${value}px`
  if (typeof value === "string") return value
  throw unsupported(name, value)
}

const word = (name: string, value: unknown): string => {
  if (typeof value === "number" || typeof value === "string") return String(value)
  throw unsupported(name, value)
}

const shadow = (name: string, value: unknown): string => {
  if (!Array.isArray(value)) throw unsupported(name, value)
  const part = (item: object, key: string) => length(name, Predicate.hasProperty(item, key) ? (item[key] ?? 0) : 0)
  return value
    .filter(Predicate.isObject)
    .map((item) => {
      const sizes = ["offsetX", "offsetY", "blurRadius", "spreadDistance"].map((key) => part(item, key)).join(" ")
      return `${sizes} ${colorFromNative(name, Predicate.hasProperty(item, "color") ? item.color : undefined)}`
    })
    .join(", ")
}

/** Moving and turning, which is all our views do. */
const transform = (name: string, value: unknown): string => {
  if (!Array.isArray(value)) throw unsupported(name, value)
  return value
    .map((step) => {
      if (Predicate.hasProperty(step, "translateX")) return `translateX(${length(name, step.translateX)})`
      if (Predicate.hasProperty(step, "translateY")) return `translateY(${length(name, step.translateY)})`
      if (Predicate.hasProperty(step, "rotate") && typeof step.rotate === "string") return `rotate(${step.rotate})`
      throw unsupported(name, value)
    })
    .join(" ")
}

type Convert = (name: string, value: unknown) => string

const each = (convert: Convert, names: string): ReadonlyArray<readonly [string, Convert]> =>
  names.split(" ").map((name) => [name, convert])

const converters = new Map<string, Convert>([
  ...each(
    length,
    "width height minWidth minHeight maxWidth maxHeight flexBasis gap rowGap columnGap top right bottom left margin marginTop marginRight marginBottom marginLeft padding paddingTop paddingRight paddingBottom paddingLeft borderWidth borderTopWidth borderRightWidth borderBottomWidth borderLeftWidth borderRadius borderTopLeftRadius borderTopRightRadius borderBottomLeftRadius borderBottomRightRadius fontSize lineHeight letterSpacing"
  ),
  ...each(
    word,
    "flexDirection flexGrow flexShrink flexWrap justifyContent alignItems alignSelf position overflow zIndex opacity borderStyle fontWeight fontStyle textAlign textDecorationLine textDecorationStyle pointerEvents"
  ),
  ...each(
    colorFromNative,
    "color backgroundColor borderColor borderTopColor borderRightColor borderBottomColor borderLeftColor textDecorationColor"
  ),
  ["boxShadow", shadow],
  ["transform", transform],
  ["fontFamily", (name, value) => `"${word(name, value)}", -apple-system, system-ui`],
  ["fontVariant", (name, value) => (Array.isArray(value) ? value.join(" ") : word(name, value))]
])

/** Names that stand for two CSS properties, or have another name there. */
const renamed: Readonly<Record<string, string>> = {
  paddingHorizontal: "paddingInline",
  paddingVertical: "paddingBlock",
  marginHorizontal: "marginInline",
  marginVertical: "marginBlock",
  fontVariant: "fontVariantNumeric"
}

/** The CSS for a native view's style props. Skips the names in `except`, which the caller handles. */
export const cssFromNative = (
  props: Readonly<Record<string, unknown>>,
  except: ReadonlySet<string> = new Set()
): Record<string, string> => {
  const css: Record<string, string> = {}
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || except.has(name)) continue
    const target = renamed[name]
    const convert = converters.get(name) ?? (target === undefined ? undefined : length)
    if (convert === undefined) throw unsupported(name, value)
    css[target ?? name] = convert(name, value)
  }
  return css
}
