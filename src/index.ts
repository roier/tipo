export {
  analyzeFontBuffer,
  CHARSET_FREQUENCY_TABLES,
  CHARSET_PRESETS,
  CJK_CHAR_FREQUENCIES,
  detectFontFormat,
  EN_ES_CHAR_FREQUENCIES,
  LATIN_EXT_CHAR_FREQUENCIES,
  parseFont,
} from './parser.js';

export {
  FALLBACK_FONT_NAMES,
  FALLBACK_FONTS,
  getFallbackAvgCharWidth,
  recommendFallback,
  resolveFallbackProfile,
} from './fallbacks.js';

export {
  calculateFallbackMetrics,
  formatOverridePercent,
} from './metrics.js';

export { generateFallbackCss, OUTPUT_FORMATS } from './css.js';

export { TipoError } from './types.js';

export type {
  CharsetPreset,
  CharWidthSample,
  ClsEstimate,
  FallbackCalculationResult,
  FallbackFontName,
  FallbackFontProfile,
  FallbackOverrides,
  FontFormat,
  FontStyle,
  FontVariationAxis,
  FvarTableMetrics,
  GenerateCssOptions,
  GeneratedFallbackOutput,
  GenericFontFamily,
  HeadTableMetrics,
  HheaTableMetrics,
  MetricComparison,
  NameTableMetrics,
  NormalizedFontMetrics,
  Os2TableMetrics,
  OutputFormat,
  ParsedFontMetrics,
  ParsedFontTables,
  ParseFontOptions,
  TipoErrorCode,
  VariableFontMetrics,
} from './types.js';
