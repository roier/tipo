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
  resolveFallbackProfiles,
} from './fallbacks.js';

export {
  calculateFallbackMetrics,
  formatOverridePercent,
} from './metrics.js';

export {
  generateBatchFallbackCss,
  generateFallbackCss,
  OUTPUT_FORMATS,
} from './css.js';

export { TipoError } from './types.js';

export type {
  BatchFontEntry,
  BatchFontFamilyGroup,
  BatchFontVariantOutput,
  CharsetPreset,
  CharWidthSample,
  ClsEstimate,
  FallbackAuditRating,
  FallbackCalculationResult,
  FallbackFontName,
  FallbackFontProfile,
  FallbackInput,
  FallbackOverrides,
  FallbackVisualAudit,
  FontFormat,
  FontMimeType,
  FontStyle,
  FontVariationAxis,
  FvarTableMetrics,
  GenerateBatchCssOptions,
  GenerateCssOptions,
  GeneratedBatchFallbackOutput,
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
  PreloadLinkDescriptor,
  SingleFallbackInput,
  TipoErrorCode,
  VariableFontMetrics,
} from './types.js';
