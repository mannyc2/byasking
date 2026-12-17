import * as Array from "effect/Array";
import * as Schema from "effect/Schema";
import { Html } from "effect/ui/html";
import { keyed, memoAll } from "../memo.js";
import { Heard } from "./heard.js";
import { BoardViewMessage, Scheme } from "./messages.js";
import { Seen, ViewedSchema } from "./seen.js";
/**
 * A plugin placed over `adapter`.
 * @stability experimental
 */
export const placedOf = (plugin, adapter) => {
    const { chord, overlay, toolbar } = plugin;
    return {
        id: plugin.id,
        overlay: overlay && ((h) => overlay(h, adapter)),
        toolbar: toolbar && ((h) => toolbar(h, adapter)),
        chord: chord && ((key, scheme) => chord(key, adapter, scheme))
    };
};
// Benign memo (PAT-19): a pure function of its keys, the adapter and each plugin's id and members, objects held weakly.
const placings = /*#__PURE__*/ keyed();
/**
 * The page's plugins placed over `adapter` (`placedOf`), the same array for the same adapter and plugins, each told by
 * its id and members (L6): so `plugins.zoomHud()` made again is the same, and a view that calls `BoardView.make` on
 * every render keeps its chord Command (`update.ts`'s `chordOf`). A plugin made with arguments (`build`, `cards`,
 * `copy`) is the same only when the page keeps it.
 * @stability experimental
 */
export const placedAll = (adapter, plugins) => memoAll(placings, [adapter, ...Array.flatMap(plugins, (p) => [p.id, p.overlay, p.toolbar, p.chord])], () => Array.map(plugins, (plugin) => placedOf(plugin, adapter)));
const isPlaced = (u) => Array.isArray(u);
/**
 * The board's view's props: the board's adapter, the scheme and label it is drawn with, and the page's plugins.
 * @stability experimental
 */
export const BoardViewProps = /*#__PURE__*/ Schema.Struct({
    adapter: ViewedSchema,
    scheme: /*#__PURE__*/ Schema.optional(Scheme),
    label: /*#__PURE__*/ Schema.optional(Schema.String),
    plugins: /*#__PURE__*/ Schema.declare(isPlaced, { expected: "the board's plugins" })
});
/**
 * The board's view's Model: the pointer's samples counted, so the board reads them in order whatever adapter it was
 * given, and the live region's words: the board's, as it says them (`Heard`), and the view's own (focus from the
 * keyboard, a plugin's chord). The board's words are the board's to say since M2, so the view keeps nothing of the
 * board's last change to read the next one against.
 * @stability unstable
 */
export const BoardViewModel = /*#__PURE__*/ Schema.Struct({
    seq: Schema.Finite,
    said: Schema.String
});
/**
 * The board's view's definition, which `make` writes once `component.ts` finishes it. It reads the board through
 * `Seen` and hears what the board says through `Heard`, each picked by the adapter in its props: each new
 * announcement comes to the update as the words its live region says (`Said`).
 * @stability experimental
 */
export const BoardViewDef = /*#__PURE__*/ Html.component({
    name: "BoardView",
    props: BoardViewProps,
    model: BoardViewModel,
    message: BoardViewMessage,
    reads: {
        board: { provider: Seen, select: (_model, props) => props.adapter },
        heard: {
            provider: Heard,
            select: (_model, props) => props.adapter,
            onChange: (said) => (said === undefined ? undefined : BoardViewMessage.Said({ words: said.message }))
        }
    }
});
