import * as Layer from "effect/Layer";
import * as A11y from "../internal/board/a11y.js";
/** An announcer over live regions in `document`, removed when the layer's scope closes. */
export declare const layerOn: (document: Document) => Layer.Layer<A11y.Announcer>;
/** The announcer over live regions in the page's document, read as the layer is built; a build with none dies. */
export declare const layerUi: Layer.Layer<A11y.Announcer>;
