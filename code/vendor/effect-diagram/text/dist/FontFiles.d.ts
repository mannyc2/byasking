import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Text from "./Text.js";
/**
 * The `Fonts` service from font files by family; other families measure as the bundled default face.
 * @stability unstable
 */
export declare const layer: (files: Readonly<Record<string, string>>) => Layer.Layer<Text.Fonts, Text.FontError, FileSystem.FileSystem>;
