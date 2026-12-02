import { FallbackCalculationResult, GenerateCssOptions, GeneratedFallbackOutput, ParsedFontMetrics } from './types.js';
/**
 * Generates production-ready, zero-CLS @font-face CSS (primary + adjusted fallback),
 * font-family stack, and <link rel="preload"> snippet.
 */
export declare function generateFallbackCss(fontOrResult: ParsedFontMetrics | FallbackCalculationResult, options?: GenerateCssOptions): GeneratedFallbackOutput;
