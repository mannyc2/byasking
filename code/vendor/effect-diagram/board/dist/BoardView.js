import { BoardView } from "./ui/board/component.js";
import { placedAll } from "./ui/board/definition.js";
/**
 * A board's view, to place in a parent's view with the parent's `h`, read through the board's view adapter alone: a
 * `Board` given is read as its `viewAdapter`. Each plugin is placed over that adapter once, here, and the same plugins
 * over the same adapter again (each by its id and members: `plugins.zoomHud()` called again is the same) are the same
 * placed array, so a view that calls `make` on every render keeps its chord Command (`update.ts`'s `chordOf`).
 * @stability experimental
 */
export const make = (board, options) => {
    const adapter = "viewAdapter" in board ? board.viewAdapter : board;
    const plugins = placedAll(adapter, options?.plugins ?? []);
    const { key, scheme, label } = options ?? {};
    return (h) => BoardView(h, { key, props: { adapter, scheme, label, plugins } });
};
/**
 * The board's own plugins, each its own module and generic in the board's model.
 * @stability experimental
 */
export * as plugins from "./ui/board/plugins.js";
