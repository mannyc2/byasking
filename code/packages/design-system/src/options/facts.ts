/** Labelled values, each in its own place. This is what to reach for instead of joining values with a separator. */
export interface FactsOptions {
  /** `columns` sets the pairs side by side, label on top. `rows` is one pair per line, label first. */
  readonly layout?: "columns" | "rows"
}

/** One pair. The value is text, or whatever the surface draws. */
export interface Fact<Value> {
  readonly label: string
  readonly value: Value
}
