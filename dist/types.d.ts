export type FontFormat = 'ttf' | 'otf' | 'woff' | 'woff2';
export type FontStyle = 'normal' | 'italic' | 'oblique';
export type GenericFontFamily = 'sans-serif' | 'serif' | 'monospace' | 'system-ui';
export type FallbackFontName = 'Arial' | 'Helvetica Neue' | 'Times New Roman' | 'Georgia' | 'Roboto' | 'Verdana' | 'Courier New';
export type TipoErrorCode = 'EMPTY_INPUT' | 'UNSUPPORTED_FORMAT' | 'CORRUPT_HEADER' | 'CORRUPT_TABLE' | 'MISSING_TABLE' | 'DECOMPRESSION_FAILED' | 'UNKNOWN_FALLBACK';
export declare class TipoError extends Error {
    readonly code: TipoErrorCode;
    constructor(code: TipoErrorCode, message: string, options?: {
        cause?: unknown;
    });
}
export interface HeadTableMetrics {
    unitsPerEm: number;
    xMin: number;
    yMin: number;
    xMax: number;
    yMax: number;
    macStyle: number;
}
export interface HheaTableMetrics {
    ascender: number;
    descender: number;
    lineGap: number;
    advanceWidthMax: number;
    numberOfHMetrics: number;
}
export interface Os2TableMetrics {
    version: number;
    xAvgCharWidth: number;
    usWeightClass: number;
    usWidthClass: number;
    sFamilyClass: number;
    panose: number[];
    fsSelection: number;
    sTypoAscender: number;
    sTypoDescender: number;
    sTypoLineGap: number;
    usWinAscent: number;
    usWinDescent: number;
    sxHeight: number | null;
    sCapHeight: number | null;
}
export interface NameTableMetrics {
    fontFamily: string;
    fontSubfamily: string;
    fullName: string;
    postScriptName: string;
    typographicFamily: string | null;
    typographicSubfamily: string | null;
    version: string | null;
}
export interface CharWidthSample {
    /** Weighted average advance width in font design units (English + Spanish frequency distribution) */
    weightedAvgWidth: number;
    /** Fraction of weighted character corpus found in font cmap (0..1) */
    coverage: number;
    /** Number of distinct characters measured */
    sampleSize: number;
    /** Strategy used to compute the average character width */
    method: 'cmap-hmtx-en-es' | 'os2-xAvgCharWidth' | 'unitsPerEm-fallback';
    /** Space character (U+0020) advance width in font units, if present */
    spaceWidth: number | null;
    /** Average lowercase a-z width in font units, if available */
    avgLowerWidth: number | null;
    /** Average uppercase A-Z width in font units, if available */
    avgUpperWidth: number | null;
}
export interface ParsedFontTables {
    head: HeadTableMetrics;
    hhea: HheaTableMetrics;
    os2: Os2TableMetrics | null;
    name: NameTableMetrics;
    numGlyphs: number;
    isFixedPitch: boolean;
    presentTables: string[];
}
export interface ParsedFontMetrics {
    format: FontFormat;
    family: string;
    subfamily: string;
    fullName: string;
    postScriptName: string;
    weight: number;
    style: FontStyle;
    category: 'sans-serif' | 'serif' | 'monospace';
    isMonospace: boolean;
    unitsPerEm: number;
    /** Effective vertical ascender used for CSS override math (positive) */
    ascent: number;
    /** Effective vertical descender used for CSS override math (negative) */
    descent: number;
    /** Effective vertical line gap used for CSS override math (>= 0) */
    lineGap: number;
    /** Which vertical metric source was selected */
    verticalMetricsSource: 'os2-typo' | 'hhea';
    capHeight: number | null;
    xHeight: number | null;
    xAvgCharWidth: number | null;
    /** Primary average character advance width used for size-adjust */
    weightedAvgCharWidth: number;
    charWidthSample: CharWidthSample;
    tables: ParsedFontTables;
}
export interface FallbackFontProfile {
    name: FallbackFontName;
    category: 'sans-serif' | 'serif' | 'monospace';
    genericFamily: 'sans-serif' | 'serif' | 'monospace';
    /** System local() PostScript / full names to include in @font-face src */
    localNames: string[];
    unitsPerEm: number;
    ascent: number;
    descent: number;
    lineGap: number;
    capHeight: number;
    xHeight: number;
    xAvgCharWidth: number;
    /** Weighted average advance width using Tipo's EN/ES frequency corpus */
    weightedAvgCharWidth: number;
    platforms: string[];
}
export interface FallbackOverrides {
    /** Multiplier ratio (e.g. 1.0425 -> 104.25%) */
    sizeAdjust: number;
    sizeAdjustPercent: string;
    /** Ratio relative to adjusted font size */
    ascentOverride: number;
    ascentOverridePercent: string;
    /** Positive magnitude ratio relative to adjusted font size */
    descentOverride: number;
    descentOverridePercent: string;
    /** Ratio relative to adjusted font size */
    lineGapOverride: number;
    lineGapOverridePercent: string;
}
export interface NormalizedFontMetrics {
    ascent: number;
    descent: number;
    lineGap: number;
    lineHeight: number;
    capHeight: number | null;
    xHeight: number | null;
    avgCharWidth: number;
}
export interface MetricComparison {
    webFont: NormalizedFontMetrics;
    rawFallback: NormalizedFontMetrics;
    adjustedFallback: NormalizedFontMetrics;
    deltas: {
        widthBeforePercent: number;
        widthAfterPercent: number;
        lineHeightBeforePercent: number;
        lineHeightAfterPercent: number;
        ascentBeforePercent: number;
        ascentAfterPercent: number;
        descentBeforePercent: number;
        descentAfterPercent: number;
    };
}
export interface ClsEstimate {
    /** Estimated layout geometry mismatch before fallback overrides (percentage points) */
    unadjustedShiftPercent: number;
    /** Estimated residual mismatch after fallback overrides (percentage points) */
    adjustedShiftPercent: number;
    /** Estimated percentage of font-swap CLS eliminated (0..99.9) */
    estimatedClsReductionPercent: number;
    rating: 'excellent' | 'good' | 'moderate';
    summary: string;
}
export interface FallbackCalculationResult {
    font: ParsedFontMetrics;
    fallback: FallbackFontProfile;
    overrides: FallbackOverrides;
    comparison: MetricComparison;
    cls: ClsEstimate;
}
export interface ParseFontOptions {
    /** Optional custom Brotli decompressor for WOFF2 (defaults to built-in pure-JS decoder) */
    decompressBrotli?: (data: Uint8Array) => Uint8Array;
    /** Optional custom zlib decompressor for WOFF 1.0 (defaults to built-in pure-JS decoder) */
    decompressZlib?: (data: Uint8Array) => Uint8Array;
}
export interface GenerateCssOptions {
    /** Override the primary @font-face font-family name */
    fontFamily?: string;
    /** Fallback font name or custom profile (defaults to auto-recommended system font) */
    fallback?: FallbackFontName | FallbackFontProfile | (string & {});
    /** Override the generated fallback @font-face font-family name (defaults to "<fontFamily> Fallback") */
    fallbackFamilyName?: string;
    /** URL for the primary @font-face src and <link rel="preload"> snippet */
    src?: string;
    /** Explicit CSS @font-face format override */
    format?: FontFormat;
    /** CSS font-weight descriptor (defaults to parsed font weight) */
    fontWeight?: number | string;
    /** CSS font-style descriptor (defaults to parsed font style) */
    fontStyle?: FontStyle;
    /** CSS font-display descriptor (defaults to 'swap') */
    fontDisplay?: 'swap' | 'optional' | 'fallback' | 'block' | 'auto';
    /** Trailing generic family in the generated font-family stack */
    genericFamily?: GenericFontFamily;
    /** Include explanatory metric comments in generated CSS (default: true) */
    includeComments?: boolean;
    /** crossorigin attribute on <link rel="preload"> (default: 'anonymous') */
    crossOrigin?: 'anonymous' | 'use-credentials' | false;
}
export interface GeneratedFallbackOutput {
    calculation: FallbackCalculationResult;
    css: string;
    primaryFontFaceCss: string;
    fallbackFontFaceCss: string;
    fontFamilyStack: string;
    preloadHtml: string;
}
