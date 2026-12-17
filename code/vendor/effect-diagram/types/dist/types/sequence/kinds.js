/** The kinds of block. */
export const blockKinds = ["loop", "alt", "opt", "par", "critical", "break", "rect"];
/** The kinds of block, to ask of any step's `type`. */
export const BLOCKS = /*#__PURE__*/ new Set(blockKinds);
/** How steps are keyed, as the catalog keys them: an id, else `from->to`, else `#index`. */
export const STEPS = { key: "steps", ends: ["from", "to"] };
