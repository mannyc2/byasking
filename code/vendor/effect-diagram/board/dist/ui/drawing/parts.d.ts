/**
 * A scene's parts as the views place by them: the selection's rings, the parts a pin keeps lit, the page's cards, the
 * minimap's boxes and the snap guides.
 */
import * as Scene from "@effect-diagram/scene/Scene";
export declare const boxesOf: (scene: Scene.Scene) => Map<string, {
    readonly role: Scene.Role;
    readonly label: string;
    readonly box: Scene.Box;
}>;
