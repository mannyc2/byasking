import { UiAtom } from "effect/ui";
import type { Viewed } from "./seen.js";
/**
 * What the board says, as its view hears it: `reads: { heard: { provider: Heard, select: (_, props) => props.adapter,
 * onChange } }`. Its readers take an `AtomRegistry` from their services, as `Seen`'s do.
 * @stability experimental
 */
export declare const Heard: UiAtom.Family<"effect-diagram/BoardView/heard", Viewed, {
    readonly message: string;
    readonly level: "polite" | "assertive";
    readonly key: string;
    readonly at: number;
} | undefined>;
