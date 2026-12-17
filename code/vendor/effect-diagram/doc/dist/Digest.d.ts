/**
 * A string's name: FNV-1a over its UTF-16 units, 32 bits, as seven base-36 digits. `seed` is the state to start from
 * (FNV-1a's offset basis unless given), so one string can have several independent names.
 */
export declare const of: (s: string, seed?: number) => string;
/**
 * The same kind of name for a long string, five to seven times as fast as `of`: four FNV-1a lanes, each taking two
 * units at a time, so their multiplies overlap instead of waiting on one another. A different name from `of`'s.
 */
export declare const ofLong: (s: string) => string;
