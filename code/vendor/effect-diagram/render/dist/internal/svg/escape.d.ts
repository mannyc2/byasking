/**
 * Text as a DOM takes it from the writer: what XML 1.0 forbids dropped (C0 controls but tab, line feed and return,
 * U+FFFE, U+FFFF and lone UTF-16 surrogates), `&<>"` kept, which the DOM escapes itself. Plain.
 * @stability unstable
 */
export declare const safeText: (s: string) => string;
/**
 * Text for XML 1.0 that reads back as it was: escapes `&<>"` and a return, and drops forbidden C0 controls,
 * U+FFFE/U+FFFF, and lone UTF-16 surrogates.
 */
export declare const xml: (s: string) => string;
/** An attribute's value, as `xml` writes text, with tab and line feed escaped too: XML reads them back as spaces. */
export declare const xmlAttr: (s: string) => string;
/**
 * Whether a CSS value cannot leave its declaration: non-empty, no `url(`, balanced `()`, `/` allowed. The writer
 * writes a colour only when it passes. Plain.
 * @stability unstable
 */
export declare const safeCssValue: (value: string) => boolean;
/**
 * A font source URL safe inside `@font-face { src: url("...") }`: http(s), relative path, or base64 font data; never a
 * bare fragment (`#…`), which names no font file.
 */
export declare const safeFontSrc: (src: string) => boolean;
export declare const ident: (s: string) => string;
export declare const idOf: (s: string) => string;
export declare const quoted: (name: string) => string;
/**
 * The `font-family` the writer gives a face: the family quoted, then the system's monospace stack for a family named
 * mono, code or courier and its sans stack for the rest; the sans stack alone for `""`. Plain.
 * @stability unstable
 */
export declare const fontStack: (name: string) => string;
/**
 * The CSS custom property a palette token is written as: `--ed-` and the token, escaped as an identifier
 * (`cssVariable("accent")` is `--ed-accent`), which a page sets to rebrand a drawing. Plain.
 * @stability unstable
 */
export declare const cssVariable: (token: string) => string;
/**
 * The writer's one number format, to `places` decimals: no negative zero, and `0` for what is not finite, so no
 * attribute ever reads `Infinity` or `NaN`.
 */
export declare const fixed: (places: number) => (v: number) => string;
/**
 * A number as the writer writes it, in every attribute and style: to a hundredth, no negative zero, `0` for what is
 * not finite. Plain.
 * @stability unstable
 */
export declare const num: (v: number) => string;
/**
 * A link's address as the writer writes it, if it is http, https, mailto, tel or relative; none otherwise, and the
 * mark is drawn unlinked. Controls are stripped, spaces kept. Plain.
 * @stability unstable
 */
export declare const safeHref: (href: string) => string | undefined;
