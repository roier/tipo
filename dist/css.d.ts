import { FallbackCalculationResult, GenerateCssOptions, GeneratedFallbackOutput, OutputFormat, ParsedFontMetrics } from './types.js';
export declare const OUTPUT_FORMATS: readonly OutputFormat[];
/**
 * Generates production-ready, zero-CLS @font-face CSS (primary + adjusted fallback),
 * font-family stack, theme/token snippets ('css', 'tailwind', 'panda'), and <link rel="preload">.
 */
export declare function generateFallbackCss(fontOrResult: ParsedFontMetrics | FallbackCalculationResult, options?: GenerateCssOptions): GeneratedFallbackOutput;
