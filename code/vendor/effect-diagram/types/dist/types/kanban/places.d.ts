import type { Card } from "./model.js";
/** The indices into `cards` of the cards in `column`, in the order the column shows them. */
export declare const placesIn: (cards: ReadonlyArray<Card>, column: string) => ReadonlyArray<number>;
