import * as Option from "effect/Option";
import { View } from "effect/ui";
import { Html } from "effect/ui/html";
import type { BoardPlugin } from "../definition.js";
/**
 * The page's card for a part, or none for a part with no card.
 * @stability experimental
 */
export type Card = <Msg>(part: string, h: Html.H<Msg>) => Option.Option<View.Content<Msg>>;
/**
 * The page's cards over the parts: `card` for a part, drawn over its mark, each measured out of sight at its mark's
 * width into `Board.resize`'s sizes.
 * @stability experimental
 */
export declare const cards: <M>(card: Card) => BoardPlugin<M>;
