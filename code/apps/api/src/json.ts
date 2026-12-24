/** A value as a store or a stub of JSON gives it back: the same shape, with whatever JSON can't hold gone. */
// SAFETY: every caller keeps plain data, which comes back from JSON as it went in. Its tests fail on any that doesn't.
export const throughJson = <A>(value: A): A => JSON.parse(JSON.stringify(value)) as A
