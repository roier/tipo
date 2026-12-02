import { CharsetPreset, FontFormat, ParsedFontMetrics, ParseFontOptions } from './types.js';
export declare const CHARSET_PRESETS: readonly CharsetPreset[];
/**
 * Blended English + Spanish web-copy character frequency table (weights sum to 1.000).
 * Captures real-world prose widths across English and Spanish storefronts, including
 * space, lowercase Latin, uppercase sentence initials, and Spanish diacritics.
 */
export declare const EN_ES_CHAR_FREQUENCIES: ReadonlyArray<readonly [string, number]>;
/**
 * Pan-European Latin Extended character frequency table (weights sum to 1.000).
 * Balances German, French, Portuguese, Spanish, and Polish prose distributions,
 * including higher noun capitalization and European diacritics.
 */
export declare const LATIN_EXT_CHAR_FREQUENCIES: ReadonlyArray<readonly [string, number]>;
/**
 * Mixed CJK + Latin proportional fallback frequency table for bilingual UIs (weights sum to 1.000).
 * Combines common Han/Kanji ideographs, Japanese kana, Hangul, and CJK punctuation (52%)
 * with bilingual UI Latin tokens, numerals, and acronyms (48%).
 */
export declare const CJK_CHAR_FREQUENCIES: ReadonlyArray<readonly [string, number]>;
export declare const CHARSET_FREQUENCY_TABLES: Readonly<Record<CharsetPreset, ReadonlyArray<readonly [string, number]>>>;
/**
 * Detects the binary font container format from its 4-byte magic signature.
 */
export declare function detectFontFormat(input: ArrayBuffer | ArrayBufferView): FontFormat;
/**
 * Parses a binary font file (.ttf, .otf, .woff, or .woff2) and extracts real OpenType metrics.
 * Runs synchronously in both browsers (over ArrayBuffer/Uint8Array) and Node.js.
 */
export declare function parseFont(input: ArrayBuffer | ArrayBufferView, options?: ParseFontOptions): ParsedFontMetrics;
/**
 * Analyzes a binary font buffer (.ttf, .otf, .woff, or .woff2) and extracts real OpenType
 * metrics, variation axes (`fvar`), and charset-weighted advance widths.
 * Alias for `parseFont`.
 */
export declare function analyzeFontBuffer(input: ArrayBuffer | ArrayBufferView, options?: ParseFontOptions): ParsedFontMetrics;
