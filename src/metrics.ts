import { getFallbackAvgCharWidth, recommendFallback, resolveFallbackProfile } from './fallbacks.js';
import {
  CharsetPreset,
  ClsEstimate,
  FallbackAuditRating,
  FallbackCalculationResult,
  FallbackFontName,
  FallbackFontProfile,
  FallbackOverrides,
  FallbackVisualAudit,
  MetricComparison,
  NormalizedFontMetrics,
  ParsedFontMetrics,
} from './types.js';

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

/**
 * Formats a CSS Fonts Level 4 percentage ratio (e.g. 1.0425 -> "104.25%", 0 -> "0%").
 */
export function formatOverridePercent(ratio: number): string {
  const pct = roundTo(ratio * 100, 2);
  if (pct === 0 || Object.is(pct, -0)) {
    return '0%';
  }
  return `${pct.toFixed(2)}%`;
}

function normalizeWebMetrics(font: ParsedFontMetrics): NormalizedFontMetrics {
  const upm = font.unitsPerEm;
  const ascent = font.ascent / upm;
  const descent = font.descent / upm; // negative
  const lineGap = font.lineGap / upm;
  return {
    ascent: roundTo(ascent, 4),
    descent: roundTo(descent, 4),
    lineGap: roundTo(lineGap, 4),
    lineHeight: roundTo(ascent + Math.abs(descent) + lineGap, 4),
    capHeight: font.capHeight !== null ? roundTo(font.capHeight / upm, 4) : null,
    xHeight: font.xHeight !== null ? roundTo(font.xHeight / upm, 4) : null,
    avgCharWidth: roundTo(font.weightedAvgCharWidth / upm, 4),
  };
}

function normalizeFallbackMetrics(
  fb: FallbackFontProfile,
  charset: CharsetPreset,
): NormalizedFontMetrics {
  const upm = fb.unitsPerEm;
  const ascent = fb.ascent / upm;
  const descent = fb.descent / upm;
  const lineGap = fb.lineGap / upm;
  const fbAvgWidth = getFallbackAvgCharWidth(fb, charset);
  return {
    ascent: roundTo(ascent, 4),
    descent: roundTo(descent, 4),
    lineGap: roundTo(lineGap, 4),
    lineHeight: roundTo(ascent + Math.abs(descent) + lineGap, 4),
    capHeight: roundTo(fb.capHeight / upm, 4),
    xHeight: roundTo(fb.xHeight / upm, 4),
    avgCharWidth: roundTo(fbAvgWidth / upm, 4),
  };
}

function relativeDeltaPercent(actual: number, target: number): number {
  if (target === 0) return 0;
  return roundTo(((actual - target) / Math.abs(target)) * 100, 2);
}

function estimateClsReduction(
  comparison: MetricComparison,
  overrides: FallbackOverrides,
): ClsEstimate {
  const { webFont, rawFallback, adjustedFallback } = comparison;

  // Unadjusted geometry drift:
  // Vertical line-box height difference directly shifts all subsequent blocks on swap (highest CLS impact).
  // Horizontal width difference causes text reflow / extra line wraps (second highest CLS impact).
  const widthDrift = Math.abs(rawFallback.avgCharWidth - webFont.avgCharWidth) / webFont.avgCharWidth;
  const lineHeightDrift = Math.abs(rawFallback.lineHeight - webFont.lineHeight) / webFont.lineHeight;
  const baselineDrift = Math.abs(rawFallback.ascent - webFont.ascent) / webFont.lineHeight;

  // Weighted composite shift score (percentage points)
  const unadjustedShift = (lineHeightDrift * 0.5 + widthDrift * 0.4 + baselineDrift * 0.1) * 100;

  // After overrides, line-height, ascent, descent, line-gap, and avgCharWidth all match 0.00%.
  // Residual visual micro-shift comes from per-glyph variance, cap/x-height proportion, and extreme size-adjust.
  let visualHeightVariance = 0.015;
  if (webFont.xHeight !== null && adjustedFallback.xHeight !== null && webFont.xHeight > 0) {
    visualHeightVariance =
      Math.abs(adjustedFallback.xHeight - webFont.xHeight) / webFont.xHeight;
  } else if (
    webFont.capHeight !== null &&
    adjustedFallback.capHeight !== null &&
    webFont.capHeight > 0
  ) {
    visualHeightVariance =
      Math.abs(adjustedFallback.capHeight - webFont.capHeight) / webFont.capHeight;
  }

  const sizeAdjustSpread = Math.abs(overrides.sizeAdjust - 1);
  // Residual CLS risk stays very low (0.4% to ~3.5%) because line box & avg advance width are locked
  const adjustedShift = Math.min(
    unadjustedShift * 0.35,
    Math.max(0.35, (visualHeightVariance * 0.08 + sizeAdjustSpread * 0.04) * 100),
  );

  const reduction =
    unadjustedShift <= 0.5
      ? 99.0
      : Math.min(99.5, Math.max(50, ((unadjustedShift - adjustedShift) / unadjustedShift) * 100));

  const roundedUnadjusted = roundTo(unadjustedShift, 2);
  const roundedAdjusted = roundTo(adjustedShift, 2);
  const roundedReduction = roundTo(reduction, 1);

  const rating: ClsEstimate['rating'] =
    roundedReduction >= 90 ? 'excellent' : roundedReduction >= 75 ? 'good' : 'moderate';

  const summary =
    unadjustedShift <= 1
      ? `Minimal baseline mismatch (${roundedUnadjusted}%). Overrides lock vertical line-box height and horizontal advance width to near-zero CLS.`
      : `Reduces estimated font-swap geometry shift from ${roundedUnadjusted}% to ~${roundedAdjusted}% (~${roundedReduction}% CLS reduction) by locking line-box height and average character width.`;

  return {
    unadjustedShiftPercent: roundedUnadjusted,
    adjustedShiftPercent: roundedAdjusted,
    estimatedClsReductionPercent: roundedReduction,
    rating,
    summary,
  };
}

function buildVisualAudit(
  font: ParsedFontMetrics,
  fallback: FallbackFontProfile,
  comparison: MetricComparison,
  overrides: FallbackOverrides,
): FallbackVisualAudit {
  const { webFont, adjustedFallback, deltas } = comparison;

  const xHeightRatio =
    webFont.xHeight !== null && webFont.xHeight > 0 && adjustedFallback.xHeight !== null
      ? roundTo(adjustedFallback.xHeight / webFont.xHeight, 4)
      : null;

  const capHeightRatio =
    webFont.capHeight !== null && webFont.capHeight > 0 && adjustedFallback.capHeight !== null
      ? roundTo(adjustedFallback.capHeight / webFont.capHeight, 4)
      : null;

  const ascentDeltaPercent = deltas.ascentBeforePercent;
  const descentDeltaPercent = deltas.descentBeforePercent;
  const weightedAdvanceDeltaPercent = deltas.widthBeforePercent;

  const warnings: string[] = [];
  const recommended = recommendFallback(font);
  const suggestion =
    recommended.name !== fallback.name
      ? ` Consider switching to "${recommended.name}".`
      : '';

  if (font.category !== fallback.category) {
    warnings.push(
      `Category mismatch: "${font.family}" is ${font.category}, but fallback "${fallback.name}" is ${fallback.category}.${suggestion}`,
    );
  }

  if (overrides.sizeAdjust < 0.8 || overrides.sizeAdjust > 1.25) {
    warnings.push(
      `Extreme size-adjust (${overrides.sizeAdjustPercent}): "${fallback.name}" raw advance width deviates by ${Math.abs(weightedAdvanceDeltaPercent).toFixed(1)}% from "${font.family}".${suggestion}`,
    );
  }

  if (xHeightRatio !== null && Math.abs(xHeightRatio - 1) > 0.15) {
    warnings.push(
      `x-height ratio deviates after size-adjust (${xHeightRatio.toFixed(2)}x vs 1.00x target): lowercase optical size will visibly jump on font swap.${suggestion}`,
    );
  }

  if (capHeightRatio !== null && Math.abs(capHeightRatio - 1) > 0.15) {
    warnings.push(
      `cap-height ratio deviates after size-adjust (${capHeightRatio.toFixed(2)}x vs 1.00x target): uppercase letter height will visibly shift on font swap.`,
    );
  }

  if (Math.abs(ascentDeltaPercent) > 25 || Math.abs(descentDeltaPercent) > 35) {
    warnings.push(
      `Large vertical baseline delta (ascent ${ascentDeltaPercent >= 0 ? '+' : ''}${ascentDeltaPercent}%, descent ${descentDeltaPercent >= 0 ? '+' : ''}${descentDeltaPercent}%): browsers without ascent-override/descent-override support will experience vertical shift.`,
    );
  }

  const sizeAdjustSpread = Math.abs(overrides.sizeAdjust - 1);
  const xHeightSpread = xHeightRatio !== null ? Math.abs(xHeightRatio - 1) : 0;
  const capHeightSpread = capHeightRatio !== null ? Math.abs(capHeightRatio - 1) : 0;

  let rating: FallbackAuditRating;
  if (
    warnings.length > 0 ||
    overrides.sizeAdjust < 0.82 ||
    overrides.sizeAdjust > 1.22 ||
    xHeightSpread > 0.15 ||
    capHeightSpread > 0.15
  ) {
    rating = 'warn';
  } else if (
    sizeAdjustSpread <= 0.1 &&
    xHeightSpread <= 0.08 &&
    capHeightSpread <= 0.08 &&
    Math.abs(ascentDeltaPercent) <= 15 &&
    Math.abs(descentDeltaPercent) <= 20
  ) {
    rating = 'excellent';
  } else {
    rating = 'good';
  }

  return {
    xHeightRatio,
    capHeightRatio,
    ascentDeltaPercent,
    descentDeltaPercent,
    weightedAdvanceDeltaPercent,
    rating,
    warnings,
  };
}

/**
 * Computes exact CSS Font Loading Level 4 fallback descriptors (`size-adjust`,
 * `ascent-override`, `descent-override`, `line-gap-override`) following the
 * Next.js / Capsize / Google Fonts metric-override formula.
 */
export function calculateFallbackMetrics(
  font: ParsedFontMetrics,
  fallback?: FallbackFontName | FallbackFontProfile | string,
): FallbackCalculationResult {
  const charset: CharsetPreset = font.charset ?? 'en-es';
  const fb = fallback ? resolveFallbackProfile(fallback) : recommendFallback(font);
  const fbAvgCharWidth = getFallbackAvgCharWidth(fb, charset);

  const webAvgRatio = font.weightedAvgCharWidth / font.unitsPerEm;
  const fbAvgRatio = fbAvgCharWidth / fb.unitsPerEm;

  const sizeAdjust = webAvgRatio / fbAvgRatio;
  const ascentOverride = font.ascent / (font.unitsPerEm * sizeAdjust);
  const descentOverride = Math.abs(font.descent) / (font.unitsPerEm * sizeAdjust);
  const lineGapOverride = Math.max(0, font.lineGap) / (font.unitsPerEm * sizeAdjust);

  const overrides: FallbackOverrides = {
    sizeAdjust: roundTo(sizeAdjust, 6),
    sizeAdjustPercent: formatOverridePercent(sizeAdjust),
    ascentOverride: roundTo(ascentOverride, 6),
    ascentOverridePercent: formatOverridePercent(ascentOverride),
    descentOverride: roundTo(descentOverride, 6),
    descentOverridePercent: formatOverridePercent(descentOverride),
    lineGapOverride: roundTo(lineGapOverride, 6),
    lineGapOverridePercent: formatOverridePercent(lineGapOverride),
  };

  const webFont = normalizeWebMetrics(font);
  const rawFallback = normalizeFallbackMetrics(fb, charset);

  const adjAscent = roundTo(ascentOverride * sizeAdjust, 4);
  const adjDescent = roundTo(-(descentOverride * sizeAdjust), 4);
  const adjLineGap = roundTo(lineGapOverride * sizeAdjust, 4);

  const adjustedFallback: NormalizedFontMetrics = {
    ascent: adjAscent,
    descent: adjDescent,
    lineGap: adjLineGap,
    lineHeight: roundTo(adjAscent + Math.abs(adjDescent) + adjLineGap, 4),
    capHeight: roundTo((fb.capHeight / fb.unitsPerEm) * sizeAdjust, 4),
    xHeight: roundTo((fb.xHeight / fb.unitsPerEm) * sizeAdjust, 4),
    avgCharWidth: roundTo((fbAvgCharWidth / fb.unitsPerEm) * sizeAdjust, 4),
  };

  const comparison: MetricComparison = {
    webFont,
    rawFallback,
    adjustedFallback,
    deltas: {
      widthBeforePercent: relativeDeltaPercent(rawFallback.avgCharWidth, webFont.avgCharWidth),
      widthAfterPercent: relativeDeltaPercent(adjustedFallback.avgCharWidth, webFont.avgCharWidth),
      lineHeightBeforePercent: relativeDeltaPercent(rawFallback.lineHeight, webFont.lineHeight),
      lineHeightAfterPercent: relativeDeltaPercent(adjustedFallback.lineHeight, webFont.lineHeight),
      ascentBeforePercent: relativeDeltaPercent(rawFallback.ascent, webFont.ascent),
      ascentAfterPercent: relativeDeltaPercent(adjustedFallback.ascent, webFont.ascent),
      descentBeforePercent: relativeDeltaPercent(
        Math.abs(rawFallback.descent),
        Math.abs(webFont.descent),
      ),
      descentAfterPercent: relativeDeltaPercent(
        Math.abs(adjustedFallback.descent),
        Math.abs(webFont.descent),
      ),
    },
  };

  const cls = estimateClsReduction(comparison, overrides);
  const audit = buildVisualAudit(font, fb, comparison, overrides);

  return {
    charset,
    font,
    fallback: fb,
    overrides,
    comparison,
    cls,
    audit,
  };
}
