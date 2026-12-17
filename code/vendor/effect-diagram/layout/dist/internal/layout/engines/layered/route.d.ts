import type * as Layout from "../../layoutTypes.js";
import { type State } from "./state.js";
/** The placement: aligned across if not yet, positioned along, lines routed, turned for the direction. */
export declare const finish: (st: State, aligned: boolean) => Layout.Placed;
