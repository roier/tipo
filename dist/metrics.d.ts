import { FallbackCalculationResult, FallbackFontName, FallbackFontProfile, ParsedFontMetrics } from './types.js';
/**
 * Formats a CSS Fonts Level 4 percentage ratio (e.g. 1.0425 -> "104.25%", 0 -> "0%").
 */
export declare function formatOverridePercent(ratio: number): string;
/**
 * Computes exact CSS Font Loading Level 4 fallback descriptors (`size-adjust`,
 * `ascent-override`, `descent-override`, `line-gap-override`) following the
 * Next.js / Capsize / Google Fonts metric-override formula.
 */
export declare function calculateFallbackMetrics(font: ParsedFontMetrics, fallback?: FallbackFontName | FallbackFontProfile | string): FallbackCalculationResult;
