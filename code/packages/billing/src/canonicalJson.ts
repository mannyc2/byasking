import type { Schema } from "effect"

const entry = (key: string, value: Schema.Json) => `${JSON.stringify(key)}:${canonicalJson(value)}`

/** JSON with every object's keys sorted and no spaces, so the same data is always the same text and the same digest. */
export const canonicalJson = (value: Schema.Json): string => {
  if (value === null || typeof value !== "object") return JSON.stringify(value)
  if (isList(value)) return `[${value.map(canonicalJson).join(",")}]`
  const fields = Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  return `{${fields.map(([key, held]) => entry(key, held)).join(",")}}`
}

export const isList = (value: Schema.Json): value is ReadonlyArray<Schema.Json> => Array.isArray(value)
