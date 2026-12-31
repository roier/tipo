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

export {
  generateInstallSnippets,
  INSTALL_TARGETS,
} from './install.js';

export { generateShopifyLiquidSnippet } from './shopify.js';

export {
  assertClsBudget,
  AUDIT_RATINGS,
  DEFAULT_CLS_BUDGET,
  evaluateClsBudget,
} from './budget.js';
export type { ClsBudgetInput } from './budget.js';

export { TipoError } from './types.js';

export type {
  BatchFontEntry,
  BatchFontFamilyGroup,
  BatchFontVariantOutput,
  CharsetPreset,
  CharWidthSample,
  ClsBudgetCheckEntry,
  ClsBudgetOptions,
  ClsBudgetReport,
  ClsBudgetSummary,
  ClsBudgetThresholds,
  ClsBudgetViolation,
  ClsBudgetViolationCode,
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
  GeneratedInstallGuide,
  GeneratedShopifyLiquidOutput,
  GenericFontFamily,
  HeadTableMetrics,
  HheaTableMetrics,
  InstallFrameworkTarget,
  InstallGuideOptions,
  InstallGuideStep,
  InstallSnippetLanguage,
  MetricComparison,
  NameTableMetrics,
  NormalizedFontMetrics,
  Os2TableMetrics,
  OutputFormat,
  ParsedFontMetrics,
  ParsedFontTables,
  ParseFontOptions,
  PreloadLinkDescriptor,
  ShopifyLiquidOptions,
  ShopifyLiquidThemeVariables,
  SingleFallbackInput,
  TipoErrorCode,
  VariableFontMetrics,
} from './types.js';
