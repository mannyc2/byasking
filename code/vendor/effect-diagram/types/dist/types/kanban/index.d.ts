/**
 * Kanban: the diagram type, the model Schema with the Schema-free `drawable` attached. Checks, salvage and agents
 * import it; a page that only draws imports `draw.ts`, and Mermaid text comes through `mermaid.ts`.
 *
 * ```ts
 * import { Kanban } from "effect-diagram/types/kanban"
 * const columns = [{ id: "todo", name: "Todo" }]
 * const drawn = yield* Diagram.draw(Kanban, { columns, cards: [{ name: "Write it", column: "todo" }] })
 * ```
 *
 * @since 1.0.0
 */
import * as Diagram from "@effect-diagram/core/Diagram";
import { type Kanban as Board } from "./model.js";
export * from "./model.js";
export type { Kanban as Model_ } from "./model.js";
export { placesIn } from "./places.js";
export declare const Kanban: Diagram.Diagram<Board, unknown>;
/** Where `move` puts a card: its column, and its place among that column's other cards as the column shows them. */
export interface MoveTo {
    readonly column: string;
    readonly index: number;
}
/**
 * Moves the card at `card` (its index in `cards`) to `to.column` at `to.index` among that column's other cards as it
 * shows them, by giving it an `order` key between its new neighbours': the list keeps its order, so a move is one
 * field and two moves at once never move each other's card. A column with an unkeyed card, or two cards keyed alike (as
 * two moves at once to one place leave them), is keyed first, in the order it shows. A card outside the list changes
 * nothing.
 */
export declare const move: {
    (card: number, to: MoveTo): (model: Board) => Board;
    (model: Board, card: number, to: MoveTo): Board;
};
