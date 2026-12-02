import { BatchFontEntry, FallbackCalculationResult, GenerateBatchCssOptions, GenerateCssOptions, GeneratedBatchFallbackOutput, GeneratedFallbackOutput, OutputFormat, ParsedFontMetrics } from './types.js';
export declare const OUTPUT_FORMATS: readonly OutputFormat[];
/**
 * Generates production-ready, zero-CLS @font-face CSS (primary + adjusted single or multi-OS fallback),
 * font-family stack, theme/token snippets ('css', 'tailwind', 'panda'), and <link rel="preload">.
 */
export declare function generateFallbackCss(fontOrResult: ParsedFontMetrics | FallbackCalculationResult, options?: GenerateCssOptions): GeneratedFallbackOutput;
/**
 * Pure batch generator that groups multiple parsed font binaries by normalized font-family
 * (inferring weight/style from OpenType OS/2 + name tables), emits a single unified stylesheet
 * with deduplicated per-family fallback overrides (supporting multi-OS cascades), and produces
 * a consolidated HTML `<link rel="preload">` manifest.
 */
export declare function generateBatchFallbackCss(entries: ReadonlyArray<BatchFontEntry>, options?: GenerateBatchCssOptions): GeneratedBatchFallbackOutput;
