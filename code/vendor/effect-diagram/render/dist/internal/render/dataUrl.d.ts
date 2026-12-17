/** Bytes as a base64 data URL of `kind` (`image/png`). */
export declare const toDataUrl: (kind: string, bytes: Uint8Array) => string;
/** A base64 data URL's kind as written (`image/png`) and its encoded data; none for any other address. */
export declare const parseDataUrl: (href: string) => {
    readonly kind: string;
    readonly data: string;
} | undefined;
/** Base64 data decoded; none when it does not decode. */
export declare const decoded: (data: string) => Uint8Array | undefined;
/** A face's bytes when its address is TrueType or OpenType data, which resvg reads; none for any other. */
export declare const resvgFace: (src: string) => Uint8Array | undefined;
