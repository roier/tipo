export type FontFormat = 'ttf' | 'otf' | 'woff' | 'woff2';
export type OutputFormat = 'css' | 'tailwind' | 'panda';
export type CharsetPreset = 'en-es' | 'latin-ext' | 'cjk';
export type FontStyle = 'normal' | 'italic' | 'oblique';
export type GenericFontFamily = 'sans-serif' | 'serif' | 'monospace' | 'system-ui';
export type FallbackFontName = 'Arial' | 'Helvetica Neue' | 'Times New Roman' | 'Georgia' | 'Roboto' | 'Verdana' | 'Courier New';
export type TipoErrorCode = 'EMPTY_INPUT' | 'UNSUPPORTED_FORMAT' | 'CORRUPT_HEADER' | 'CORRUPT_TABLE' | 'MISSING_TABLE' | 'DECOMPRESSION_FAILED' | 'UNKNOWN_FALLBACK' | 'INVALID_OPTION';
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
export interface FontVariationAxis {
    /** 4-character OpenType axis tag (e.g. 'wght', 'wdth', 'opsz', 'slnt', 'ital') */
    tag: string;
    /** Minimum axis coordinate (OpenType Fixed 16.16) */
    minValue: number;
    /** Default axis coordinate (OpenType Fixed 16.16) */
    defaultValue: number;
    /** Maximum axis coordinate (OpenType Fixed 16.16) */
    maxValue: number;
    /** OpenType axis flags (bit 0 = HIDDEN_AXIS) */
    flags: number;
    /** Name table ID for the human-readable axis name */
    axisNameID: number;
}
export interface FvarTableMetrics {
    majorVersion: number;
    minorVersion: number;
    axesCount: number;
    axisSize: number;
    axes: FontVariationAxis[];
}
export interface VariableFontMetrics {
    isVariable: boolean;
    axes: FontVariationAxis[];
    weightRange?: [number, number];
}
export interface CharWidthSample {
    /** Character frequency preset used for weighted width calculation */
    charset: CharsetPreset;
    /** Weighted average advance width in font design units */
    weightedAvgWidth: number;
    /** Fraction of weighted character corpus found in font cmap (0..1) */
    coverage: number;
    /** Number of distinct characters measured */
    sampleSize: number;
    /** Strategy used to compute the average character width */
    method: 'cmap-hmtx-en-es' | 'cmap-hmtx-latin-ext' | 'cmap-hmtx-cjk' | 'os2-xAvgCharWidth' | 'unitsPerEm-fallback';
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
    fvar: FvarTableMetrics | null;
    numGlyphs: number;
    isFixedPitch: boolean;
    presentTables: string[];
}
export interface ParsedFontMetrics {
    format: FontFormat;
    /** Active character frequency preset used during metric analysis */
    charset: CharsetPreset;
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
    /** Variable font variation axis summary parsed from the OpenType fvar table */
    variable?: VariableFontMetrics;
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
    /** Weighted average advance width using Tipo's default EN/ES frequency corpus */
    weightedAvgCharWidth: number;
    /** Optional charset-specific calibrated weighted average advance widths */
    charsetAvgCharWidth?: Readonly<Partial<Record<CharsetPreset, number>>>;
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
    charset: CharsetPreset;
    font: ParsedFontMetrics;
    fallback: FallbackFontProfile;
    overrides: FallbackOverrides;
    comparison: MetricComparison;
    cls: ClsEstimate;
}
export interface ParseFontOptions {
    /** Character frequency weighting preset (defaults to 'en-es') */
    charset?: CharsetPreset;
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
    /**
     * Output syntax format: 'css' (default), 'tailwind' (Tailwind CSS v4 @theme),
     * or 'panda' (Panda CSS tokens.fonts snippet).
     * Also accepts a legacy binary FontFormat ('ttf' | 'otf' | 'woff' | 'woff2') for v1.0
     * compatibility; prefer `fontFormat` when overriding the binary @font-face format().
     */
    format?: OutputFormat | FontFormat;
    /** Explicit CSS @font-face binary format override ('ttf' | 'otf' | 'woff' | 'woff2') */
    fontFormat?: FontFormat;
    /** CSS font-weight descriptor (defaults to variable wght range or parsed font weight) */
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
    format: OutputFormat;
    charset: CharsetPreset;
    calculation: FallbackCalculationResult;
    css: string;
    primaryFontFaceCss: string;
    fallbackFontFaceCss: string;
    fontFamilyStack: string;
    preloadHtml: string;
    /** Extracted theme/token block for 'tailwind' (@theme) or 'panda' (tokens.fonts) formats */
    themeSnippet?: string;
}
