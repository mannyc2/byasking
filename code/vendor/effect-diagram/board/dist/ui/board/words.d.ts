/**
 * The parts a pin keeps lit. The live region's words are the board's since M2 (`internal/board/words.ts`): it says them
 * through its announcer, and the view shows what it hears (`heard.ts`).
 */
import type * as Scene from "@effect-diagram/scene/Scene";
export declare const tied: (scene: Scene.Scene, part: string) => any;
