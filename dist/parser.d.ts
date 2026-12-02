import { FontFormat, ParsedFontMetrics, ParseFontOptions } from './types.js';
/**
 * Blended English + Spanish web-copy character frequency table (weights sum to 1.000).
 * Captures real-world prose widths across English and Spanish storefronts, including
 * space, lowercase Latin, uppercase sentence initials, and Spanish diacritics.
 */
export declare const EN_ES_CHAR_FREQUENCIES: ReadonlyArray<readonly [string, number]>;
/**
 * Detects the binary font container format from its 4-byte magic signature.
 */
export declare function detectFontFormat(input: ArrayBuffer | ArrayBufferView): FontFormat;
/**
 * Parses a binary font file (.ttf, .otf, .woff, or .woff2) and extracts real OpenType metrics.
 * Runs synchronously in both browsers (over ArrayBuffer/Uint8Array) and Node.js.
 */
export declare function parseFont(input: ArrayBuffer | ArrayBufferView, options?: ParseFontOptions): ParsedFontMetrics;
