export {
  detectFontFormat,
  EN_ES_CHAR_FREQUENCIES,
  parseFont,
} from './parser.js';

export {
  FALLBACK_FONT_NAMES,
  FALLBACK_FONTS,
  recommendFallback,
  resolveFallbackProfile,
} from './fallbacks.js';

export {
  calculateFallbackMetrics,
  formatOverridePercent,
} from './metrics.js';

export { generateFallbackCss } from './css.js';

export { TipoError } from './types.js';

export type {
  CharWidthSample,
  ClsEstimate,
  FallbackCalculationResult,
  FallbackFontName,
  FallbackFontProfile,
  FallbackOverrides,
  FontFormat,
  FontStyle,
  GenerateCssOptions,
  GeneratedFallbackOutput,
  GenericFontFamily,
  HeadTableMetrics,
  HheaTableMetrics,
  MetricComparison,
  NameTableMetrics,
  NormalizedFontMetrics,
  Os2TableMetrics,
  ParsedFontMetrics,
  ParsedFontTables,
  ParseFontOptions,
  TipoErrorCode,
} from './types.js';
