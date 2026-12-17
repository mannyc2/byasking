/**
 * PNG without compression, from straight-alpha RGBA: the bytes resvg reads back fastest, for a picture a frame draws
 * and the next one reads again (`Frames`' layers). Its rows are stored as they are (filter none) in deflate's stored
 * blocks, so writing it is a copy and two checksums, and reading it is a copy. Plain.
 */
/**
 * `rgba` (straight alpha, `width * height * 4` bytes, row by row) as a PNG whose image data is stored, not
 * compressed.
 */
export declare const stored: (width: number, height: number, rgba: Uint8Array) => Uint8Array;
