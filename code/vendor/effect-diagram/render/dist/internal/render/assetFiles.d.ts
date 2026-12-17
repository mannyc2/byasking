import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import { Assets } from "./assets.js";
/**
 * Pictures from files under `root`: an `asset:` id and a relative address both name a file there (its query and
 * fragment dropped, `%` escapes decoded). An address that leaves the folder, through `..` or a link, is refused, and so
 * is a web address: this layer reads no network.
 * @stability unstable
 */
export declare const layerFiles: (root: string) => Layer.Layer<Assets, never, FileSystem.FileSystem | Path.Path>;
