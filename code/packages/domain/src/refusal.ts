import { type Cause, ErrorReporter, Schema } from "effect"

type RefusalClass<Self, Brand, Tag extends string, Fields extends Schema.Struct.Fields> = Schema.Class<
  Self,
  Schema.TaggedStruct<Tag, Fields>,
  Cause.YieldableError & Brand & { readonly [ErrorReporter.ignore]: boolean }
>

/**
 * A `Schema.TaggedError` for a refusal: a failure whoever called can act on, so it is never reported as a fault. `words`
 * is its message, in the form `<what>. <why>. Fix: <step>`, read from its own fields.
 */
export function Refusal<Self, Brand>(): <const Tag extends string, const Fields extends Schema.Struct.Fields>(
  tag: Tag,
  fields: Fields,
  words: (refused: Schema.Struct<Fields>["Type"]) => string
) => RefusalClass<Self, Brand, Tag, Fields>
export function Refusal() {
  return (tag: string, fields: Schema.Struct.Fields, words: (refused: object) => string) => {
    class Refused extends Schema.TaggedError<Refused, { readonly brand: unique symbol }>()(tag, fields) {
      readonly [ErrorReporter.ignore] = true
      override get message() {
        return words(this)
      }
    }
    return Refused
  }
}
