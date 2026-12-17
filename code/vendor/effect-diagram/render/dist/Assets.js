import * as Option from "effect/Option";
import { mimeOf as mimeOfBytes, sizeOf as sizeOfBytes } from "./internal/render/imageHeader.js";
export { isPublicAddress } from "./internal/render/assetAddress.js";
export { layerFiles } from "./internal/render/assetFiles.js";
export { layerHttp, PinnedHost } from "./internal/render/assetHttp.js";
export { AssetError, Assets, findAll, layerMemory, pictures, resolveAll, ResolveImage } from "./internal/render/assets.js";
/**
 * A picture's kind from its signature (PNG, JPEG, WebP, GIF, AVIF); none for anything else, SVG included.
 * @stability unstable
 */
export const mimeOf = (bytes) => Option.fromUndefinedOr(mimeOfBytes(bytes));
/**
 * A picture's own size in pixels, from its header; none when the header does not read.
 * @stability unstable
 */
export const sizeOf = (bytes) => Option.fromUndefinedOr(sizeOfBytes(bytes));
