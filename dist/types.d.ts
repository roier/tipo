export type FontFormat = 'ttf' | 'otf' | 'woff' | 'woff2';
export type FontMimeType = 'font/woff2' | 'font/woff' | 'font/otf' | 'font/ttf';
export interface PreloadLinkDescriptor {
    rel: 'preload';
    href: string;
    as: 'font';
    type: FontMimeType;
    crossOrigin?: 'anonymous' | 'use-credentials';
}
export type OutputFormat = 'css' | 'tailwind' | 'panda';
export type CharsetPreset = 'en-es' | 'latin-ext' | 'cjk';
export type FontStyle = 'normal' | 'italic' | 'oblique';
export type GenericFontFamily = 'sans-serif' | 'serif' | 'monospace' | 'system-ui';
export type FallbackFontName = 'Arial' | 'Helvetica Neue' | 'SF Pro' | 'Segoe UI' | 'Liberation Sans' | 'Noto Sans' | 'Times New Roman' | 'Georgia' | 'Roboto' | 'Verdana' | 'Courier New';
export type SingleFallbackInput = FallbackFontName | FallbackFontProfile | (string & {});
/**
 * Accepts a single fallback name/profile, a comma-separated fallback list
 * (e.g. `'Arial,"Helvetica Neue"'`), or an array of OS fallback names/profiles
 * (e.g. `['SF Pro', 'Segoe UI', 'Arial']`).
 */
export type FallbackInput = SingleFallbackInput | ReadonlyArray<SingleFallbackInput>;
export type TipoErrorCode = 'EMPTY_INPUT' | 'UNSUPPORTED_FORMAT' | 'CORRUPT_HEADER' | 'CORRUPT_TABLE' | 'MISSING_TABLE' | 'DECOMPRESSION_FAILED' | 'UNKNOWN_FALLBACK' | 'INVALID_OPTION' | 'CLS_BUDGET_EXCEEDED';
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
export type FallbackAuditRating = 'excellent' | 'good' | 'warn';
export interface FallbackVisualAudit {
    /** Adjusted fallback x-height / web font x-height (1.000 = exact match; null if web font lacks OS/2 sxHeight) */
    xHeightRatio: number | null;
    /** Adjusted fallback cap-height / web font cap-height (1.000 = exact match; null if web font lacks OS/2 sCapHeight) */
    capHeightRatio: number | null;
    /** Relative raw ascent difference before overrides (%) */
    ascentDeltaPercent: number;
    /** Relative raw descent difference before overrides (%) */
    descentDeltaPercent: number;
    /** Relative raw weighted advance width difference before overrides (%) */
    weightedAdvanceDeltaPercent: number;
    /** Overall visual fidelity rating of the fallback pairing */
    rating: FallbackAuditRating;
    /** Actionable warnings when the chosen fallback deviates excessively from the web font */
    warnings: string[];
}
export interface FallbackCalculationResult {
    charset: CharsetPreset;
    font: ParsedFontMetrics;
    fallback: FallbackFontProfile;
    overrides: FallbackOverrides;
    comparison: MetricComparison;
    cls: ClsEstimate;
    audit: FallbackVisualAudit;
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
    /**
     * Fallback font name, custom profile, comma-separated cascade (e.g. `'Arial,"Helvetica Neue"'`),
     * or array of OS fallbacks (e.g. `['SF Pro', 'Segoe UI', 'Arial']`).
     * Defaults to auto-recommended system font.
     */
    fallback?: FallbackInput;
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
    /** Optional CSS unicode-range descriptor for subsetted web fonts */
    unicodeRange?: string;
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
    /** Resolved primary @font-face font-family name */
    fontFamily: string;
    /** Primary (first) fallback calculation */
    calculation: FallbackCalculationResult;
    /** All per-OS fallback calculations in cascade order */
    fallbackCalculations: FallbackCalculationResult[];
    /** Generated fallback @font-face family names in cascade order */
    fallbackFamilyNames: string[];
    css: string;
    /** Critical @font-face rules (primary + adjusted fallbacks) without comments or theme tokens, ready for SSR <head> inlining */
    criticalCss: string;
    primaryFontFaceCss: string;
    fallbackFontFaceCss: string;
    fontFamilyStack: string;
    preloadHtml: string;
    /** Structured preload link descriptor compatible with Next.js, Remix, and Shopify Hydrogen links() */
    preloadLink: PreloadLinkDescriptor;
    /** Extracted theme/token block for 'tailwind' (@theme) or 'panda' (tokens.fonts) formats */
    themeSnippet?: string;
}
export interface BatchFontEntry {
    /** Parsed font metrics (from parseFont / analyzeFontBuffer) */
    font: ParsedFontMetrics;
    /** URL for @font-face src and <link rel="preload"> */
    src?: string;
    /** Optional explicit font-family override (defaults to normalized family from OS/2 + name tables) */
    fontFamily?: string;
    /** Optional per-entry fallback override */
    fallback?: FallbackInput;
    /** Optional per-entry fallback family name override */
    fallbackFamilyName?: string;
    /** Optional explicit CSS font-weight override */
    fontWeight?: number | string;
    /** Optional explicit CSS font-style override */
    fontStyle?: FontStyle;
    /** Optional explicit CSS font-display override */
    fontDisplay?: 'swap' | 'optional' | 'fallback' | 'block' | 'auto';
    /** Optional explicit binary font format override */
    fontFormat?: FontFormat;
    /** Optional CSS unicode-range descriptor */
    unicodeRange?: string;
    /** Optional source filename label for metadata and derived src */
    fileName?: string;
}
export interface GenerateBatchCssOptions {
    /** Default fallback font(s) or cascade when an entry doesn't specify one */
    fallback?: FallbackInput;
    /** Output syntax format: 'css' | 'tailwind' | 'panda' (default: 'css') */
    format?: OutputFormat;
    /** Default CSS font-display descriptor (default: 'swap') */
    fontDisplay?: 'swap' | 'optional' | 'fallback' | 'block' | 'auto';
    /** Include explanatory metric header comments (default: true) */
    includeComments?: boolean;
    /** crossorigin attribute on <link rel="preload"> tags (default: 'anonymous') */
    crossOrigin?: 'anonymous' | 'use-credentials' | false;
    /** Public URL prefix when entry.src is omitted (default: '/fonts') */
    publicBase?: string;
}
export interface BatchFontVariantOutput {
    fileName?: string;
    src: string;
    fontFamily: string;
    fontWeight: number | string;
    fontStyle: FontStyle;
    unicodeRange?: string;
    primaryFontFaceCss: string;
    preloadHtml: string;
    preloadLink: PreloadLinkDescriptor;
    calculation: FallbackCalculationResult;
}
export interface BatchFontFamilyGroup {
    fontFamily: string;
    slug: string;
    fallbackFamilyNames: string[];
    genericFamily: GenericFontFamily;
    fontFamilyStack: string;
    /** Representative (normal / weight closest to 400) primary fallback calculation for this family */
    calculation: FallbackCalculationResult;
    /** All per-OS fallback calculations in cascade order for this family */
    fallbackCalculations: FallbackCalculationResult[];
    fallbackFontFaceCss: string;
    variants: BatchFontVariantOutput[];
    preloadHtml: string[];
    css: string;
}
export interface GeneratedBatchFallbackOutput {
    format: OutputFormat;
    totalFonts: number;
    families: BatchFontFamilyGroup[];
    css: string;
    /** Critical @font-face rules (all variants + deduplicated fallbacks) without comments or theme tokens, ready for SSR <head> inlining */
    criticalCss: string;
    preloadHtml: string;
    /** Deduplicated structured preload link descriptors compatible with Next.js, Remix, and Shopify Hydrogen links() */
    preloadLinks: PreloadLinkDescriptor[];
    themeSnippet?: string;
}
export type InstallFrameworkTarget = 'html' | 'tailwind' | 'vite' | 'nextjs' | 'shopify';
export type InstallSnippetLanguage = 'bash' | 'html' | 'css' | 'ts' | 'tsx' | 'liquid';
export interface ShopifyLiquidThemeVariables {
    /** Optional CSS variable alias for body typography (e.g. '--font-body-family' in Shopify Dawn) */
    body?: string;
    /** Optional CSS variable alias for heading typography (e.g. '--font-heading-family' in Shopify Dawn) */
    heading?: string;
}
export interface ShopifyLiquidOptions {
    /** System fallback font name, cascade, or custom profile (used when input is ParsedFontMetrics) */
    fallback?: FallbackInput;
    /** Rewrite local/relative font URLs to Shopify's `{{ 'file.woff2' | asset_url }}` filter (default: true) */
    useAssetUrl?: boolean;
    /** In batch mode, preload only one primary regular/variable variant per family (default: true) */
    preloadPrimaryOnly?: boolean;
    /** Include explanatory Liquid `{%- comment -%}` header (default: true) */
    includeComments?: boolean;
    /** Optional Shopify theme CSS variable aliases (e.g. `{ body: '--font-body-family', heading: '--font-heading-family' }`) */
    themeVariables?: ShopifyLiquidThemeVariables;
}
export interface GeneratedShopifyLiquidOutput {
    /** Complete `snippets/tipo-fonts.liquid` output (comment + preload links + inline `<style>`) */
    snippet: string;
    /** Preload `<link rel="preload">` tags only */
    preloadLiquid: string;
    /** Inline `<style>` block with `@font-face`, fallback overrides, and `:root` `--font-*` tokens */
    styleBlock: string;
    /** Referenced font asset filenames in `assets/` */
    assetFiles: string[];
    /** Font asset filenames selected for `<link rel="preload">` */
    preloadAssets: string[];
    /** Generated `:root` CSS custom properties keyed by variable name */
    fontVariables: Record<string, string>;
}
export interface InstallGuideOptions {
    /** Target framework / workflow (default: 'html') */
    target?: InstallFrameworkTarget;
    /** Public font directory path shown in Step 1 (default: 'public/fonts') */
    fontsDir?: string;
    /** CSS output path shown in Step 2 (defaults per framework, e.g. 'styles/fonts.css') */
    cssPath?: string;
    /** Optional fallback font(s) used in generated CLI / Vite snippets */
    fallback?: FallbackInput;
}
export interface InstallGuideStep {
    step: 1 | 2 | 3;
    title: string;
    description: string;
    fileLabel: string;
    language: InstallSnippetLanguage;
    code: string;
    secondaryFileLabel?: string;
    secondaryLanguage?: InstallSnippetLanguage;
    secondaryCode?: string;
}
export interface GeneratedInstallGuide {
    target: InstallFrameworkTarget;
    fontFamily: string;
    slug: string;
    cssVariable: string;
    fontFamilyStack: string;
    clsVerifySnippet: string;
    steps: [InstallGuideStep, InstallGuideStep, InstallGuideStep];
}
export interface ClsBudgetOptions {
    /**
     * Maximum allowed residual geometry shift percentage after Tipo overrides
     * (`cls.adjustedShiftPercent`). Defaults to `2.5` (2.5%).
     */
    maxCls?: number;
    /**
     * Minimum required visual audit rating (`'excellent' | 'good' | 'warn'`).
     * Ranking order: `'excellent' > 'good' > 'warn'`. Defaults to `'good'`.
     */
    minRating?: FallbackAuditRating;
    /**
     * Optional maximum allowed `|sizeAdjust - 1| * 100` spread in percent
     * (e.g. `25` enforces `75% <= size-adjust <= 125%`).
     */
    maxSizeAdjustSpreadPercent?: number;
    /**
     * When evaluating a `GeneratedBatchFallbackOutput`, also evaluate every individual
     * weight/italic variant against the family's primary fallback (default: `true`).
     */
    includeVariants?: boolean;
}
export type ClsBudgetViolationCode = 'MAX_CLS_EXCEEDED' | 'MIN_RATING_NOT_MET' | 'MAX_SIZE_ADJUST_SPREAD_EXCEEDED';
export interface ClsBudgetViolation {
    code: ClsBudgetViolationCode;
    message: string;
    actual: number | string;
    limit: number | string;
}
export interface ClsBudgetCheckEntry {
    fontFamily: string;
    fileName?: string;
    fontWeight: number | string;
    fontStyle: FontStyle;
    fallback: FallbackFontName;
    adjustedShiftPercent: number;
    unadjustedShiftPercent: number;
    estimatedClsReductionPercent: number;
    sizeAdjustPercent: string;
    rating: FallbackAuditRating;
    warnings: string[];
    passed: boolean;
    violations: ClsBudgetViolation[];
}
export interface ClsBudgetThresholds {
    maxCls: number;
    minRating: FallbackAuditRating;
    maxSizeAdjustSpreadPercent?: number;
}
export interface ClsBudgetSummary {
    totalChecks: number;
    passedChecks: number;
    failedChecks: number;
    worstAdjustedShiftPercent: number;
    worstRating: FallbackAuditRating;
}
export interface ClsBudgetReport {
    passed: boolean;
    thresholds: ClsBudgetThresholds;
    summary: ClsBudgetSummary;
    checks: ClsBudgetCheckEntry[];
    failures: ClsBudgetCheckEntry[];
}
