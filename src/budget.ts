import { calculateFallbackMetrics } from './metrics.js';
import {
  ClsBudgetCheckEntry,
  ClsBudgetOptions,
  ClsBudgetReport,
  ClsBudgetThresholds,
  ClsBudgetViolation,
  FallbackAuditRating,
  FallbackCalculationResult,
  FontStyle,
  GeneratedBatchFallbackOutput,
  GeneratedFallbackOutput,
  ParsedFontMetrics,
  TipoError,
} from './types.js';

export const AUDIT_RATINGS: readonly FallbackAuditRating[] = ['excellent', 'good', 'warn'];

export const DEFAULT_CLS_BUDGET: Readonly<{
  maxCls: number;
  minRating: FallbackAuditRating;
}> = {
  maxCls: 2.5,
  minRating: 'good',
};

const RATING_RANK: Readonly<Record<FallbackAuditRating, number>> = {
  warn: 0,
  good: 1,
  excellent: 2,
};

export type ClsBudgetInput =
  | ParsedFontMetrics
  | FallbackCalculationResult
  | GeneratedFallbackOutput
  | GeneratedBatchFallbackOutput;

function isCalculationResult(input: ClsBudgetInput): input is FallbackCalculationResult {
  return 'overrides' in input && 'fallback' in input && 'font' in input;
}

function isGeneratedSingle(input: ClsBudgetInput): input is GeneratedFallbackOutput {
  return 'primaryFontFaceCss' in input && 'calculation' in input;
}

function isGeneratedBatch(input: ClsBudgetInput): input is GeneratedBatchFallbackOutput {
  return 'families' in input && 'preloadLinks' in input;
}

function roundTo2(value: number): number {
  return Math.round(value * 100) / 100;
}

function resolveDefaultWeight(font: ParsedFontMetrics): number | string {
  const range = font.variable?.weightRange;
  if (range) {
    return range[0] === range[1] ? range[0] : `${range[0]} ${range[1]}`;
  }
  return font.weight;
}

function validateBudgetOptions(options: ClsBudgetOptions): {
  thresholds: ClsBudgetThresholds;
  includeVariants: boolean;
} {
  const maxCls = options.maxCls ?? DEFAULT_CLS_BUDGET.maxCls;
  if (typeof maxCls !== 'number' || !Number.isFinite(maxCls) || maxCls < 0) {
    throw new TipoError(
      'INVALID_OPTION',
      `Invalid maxCls "${String(options.maxCls)}". Expected a non-negative finite number (percentage points).`,
    );
  }

  const minRating = options.minRating ?? DEFAULT_CLS_BUDGET.minRating;
  if (minRating !== 'excellent' && minRating !== 'good' && minRating !== 'warn') {
    throw new TipoError(
      'INVALID_OPTION',
      `Invalid minRating "${String(options.minRating)}". Expected: ${AUDIT_RATINGS.join(', ')}.`,
    );
  }

  const maxSizeAdjustSpreadPercent = options.maxSizeAdjustSpreadPercent;
  if (
    maxSizeAdjustSpreadPercent !== undefined &&
    (typeof maxSizeAdjustSpreadPercent !== 'number' ||
      !Number.isFinite(maxSizeAdjustSpreadPercent) ||
      maxSizeAdjustSpreadPercent < 0)
  ) {
    throw new TipoError(
      'INVALID_OPTION',
      `Invalid maxSizeAdjustSpreadPercent "${String(maxSizeAdjustSpreadPercent)}". Expected a non-negative finite number.`,
    );
  }

  return {
    thresholds: {
      maxCls,
      minRating,
      ...(maxSizeAdjustSpreadPercent !== undefined ? { maxSizeAdjustSpreadPercent } : {}),
    },
    includeVariants: options.includeVariants ?? true,
  };
}

interface CandidateCalculation {
  fontFamily: string;
  fileName?: string;
  fontWeight: number | string;
  fontStyle: FontStyle;
  calculation: FallbackCalculationResult;
}

function collectCandidates(
  input: ClsBudgetInput,
  includeVariants: boolean,
): CandidateCalculation[] {
  if (isGeneratedBatch(input)) {
    if (input.families.length === 0) {
      throw new TipoError(
        'EMPTY_INPUT',
        'evaluateClsBudget requires at least one font family in batch output.',
      );
    }

    const candidates: CandidateCalculation[] = [];
    for (const family of input.families) {
      const seen = new Set<string>();
      const calcs =
        family.fallbackCalculations.length > 0 ? family.fallbackCalculations : [family.calculation];

      for (const calc of calcs) {
        const matchedVariant = family.variants.find((v) => v.calculation.font === calc.font);
        const fontWeight = matchedVariant?.fontWeight ?? resolveDefaultWeight(calc.font);
        const fontStyle = matchedVariant?.fontStyle ?? calc.font.style;
        const key = `${String(fontWeight)}::${fontStyle}::${calc.fallback.name}`;
        if (!seen.has(key)) {
          seen.add(key);
          candidates.push({
            fontFamily: family.fontFamily,
            ...(matchedVariant?.fileName ? { fileName: matchedVariant.fileName } : {}),
            fontWeight,
            fontStyle,
            calculation: calc,
          });
        }
      }

      if (includeVariants) {
        for (const variant of family.variants) {
          const key = `${String(variant.fontWeight)}::${variant.fontStyle}::${variant.calculation.fallback.name}`;
          if (!seen.has(key)) {
            seen.add(key);
            candidates.push({
              fontFamily: variant.fontFamily,
              ...(variant.fileName ? { fileName: variant.fileName } : {}),
              fontWeight: variant.fontWeight,
              fontStyle: variant.fontStyle,
              calculation: variant.calculation,
            });
          }
        }
      }
    }
    return candidates;
  }

  if (isGeneratedSingle(input)) {
    const calcs =
      input.fallbackCalculations.length > 0 ? input.fallbackCalculations : [input.calculation];
    return calcs.map((calc) => ({
      fontFamily: input.fontFamily || calc.font.family,
      fontWeight: resolveDefaultWeight(calc.font),
      fontStyle: calc.font.style,
      calculation: calc,
    }));
  }

  const calc = isCalculationResult(input) ? input : calculateFallbackMetrics(input);
  return [
    {
      fontFamily: calc.font.family,
      fontWeight: resolveDefaultWeight(calc.font),
      fontStyle: calc.font.style,
      calculation: calc,
    },
  ];
}

function evaluateCandidate(
  candidate: CandidateCalculation,
  thresholds: ClsBudgetThresholds,
): ClsBudgetCheckEntry {
  const { calculation } = candidate;
  const { adjustedShiftPercent, unadjustedShiftPercent, estimatedClsReductionPercent } =
    calculation.cls;
  const { rating, warnings } = calculation.audit;
  const violations: ClsBudgetViolation[] = [];

  if (adjustedShiftPercent > thresholds.maxCls) {
    violations.push({
      code: 'MAX_CLS_EXCEEDED',
      message: `Residual font-swap shift ${adjustedShiftPercent.toFixed(2)}% exceeds maxCls budget of ${thresholds.maxCls.toFixed(2)}%`,
      actual: adjustedShiftPercent,
      limit: thresholds.maxCls,
    });
  }

  if (RATING_RANK[rating] < RATING_RANK[thresholds.minRating]) {
    const firstWarning = warnings[0] ? ` (${warnings[0]})` : '';
    violations.push({
      code: 'MIN_RATING_NOT_MET',
      message: `Audit rating "${rating}" is below required minimum "${thresholds.minRating}"${firstWarning}`,
      actual: rating,
      limit: thresholds.minRating,
    });
  }

  if (thresholds.maxSizeAdjustSpreadPercent !== undefined) {
    const spreadPercent = roundTo2(Math.abs(calculation.overrides.sizeAdjust - 1) * 100);
    if (spreadPercent > thresholds.maxSizeAdjustSpreadPercent) {
      violations.push({
        code: 'MAX_SIZE_ADJUST_SPREAD_EXCEEDED',
        message: `size-adjust spread ${spreadPercent.toFixed(2)}% (${calculation.overrides.sizeAdjustPercent}) exceeds ${thresholds.maxSizeAdjustSpreadPercent.toFixed(2)}% limit`,
        actual: spreadPercent,
        limit: thresholds.maxSizeAdjustSpreadPercent,
      });
    }
  }

  return {
    fontFamily: candidate.fontFamily,
    ...(candidate.fileName ? { fileName: candidate.fileName } : {}),
    fontWeight: candidate.fontWeight,
    fontStyle: candidate.fontStyle,
    fallback: calculation.fallback.name,
    adjustedShiftPercent,
    unadjustedShiftPercent,
    estimatedClsReductionPercent,
    sizeAdjustPercent: calculation.overrides.sizeAdjustPercent,
    rating,
    warnings: [...warnings],
    passed: violations.length === 0,
    violations,
  };
}

/**
 * Evaluates a Tipo font calculation, single CSS output, or batch stylesheet
 * against strict CLS and visual audit budget thresholds for CI gating.
 */
export function evaluateClsBudget(
  input: ClsBudgetInput,
  options: ClsBudgetOptions = {},
): ClsBudgetReport {
  const { thresholds, includeVariants } = validateBudgetOptions(options);
  const candidates = collectCandidates(input, includeVariants);
  const checks = candidates.map((candidate) => evaluateCandidate(candidate, thresholds));
  const failures = checks.filter((entry) => !entry.passed);

  let worstAdjustedShiftPercent = 0;
  let worstRating: FallbackAuditRating = 'excellent';

  for (const check of checks) {
    if (check.adjustedShiftPercent > worstAdjustedShiftPercent) {
      worstAdjustedShiftPercent = check.adjustedShiftPercent;
    }
    if (RATING_RANK[check.rating] < RATING_RANK[worstRating]) {
      worstRating = check.rating;
    }
  }

  return {
    passed: failures.length === 0,
    thresholds,
    summary: {
      totalChecks: checks.length,
      passedChecks: checks.length - failures.length,
      failedChecks: failures.length,
      worstAdjustedShiftPercent,
      worstRating,
    },
    checks,
    failures,
  };
}

/**
 * Evaluates CLS budget thresholds and throws `TipoError('CLS_BUDGET_EXCEEDED')`
 * if any font/fallback pairing fails the gate.
 */
export function assertClsBudget(
  input: ClsBudgetInput,
  options: ClsBudgetOptions = {},
): ClsBudgetReport {
  const report = evaluateClsBudget(input, options);
  if (!report.passed) {
    const details = report.failures
      .map((entry) => {
        const label = entry.fileName
          ? `${entry.fontFamily} (${entry.fileName})`
          : `${entry.fontFamily} (${entry.fontWeight} ${entry.fontStyle})`;
        const reasons = entry.violations.map((v) => v.message).join('; ');
        return `${label} -> ${entry.fallback}: ${reasons}`;
      })
      .join(' | ');
    throw new TipoError(
      'CLS_BUDGET_EXCEEDED',
      `CLS budget gate failed (${report.summary.failedChecks}/${report.summary.totalChecks} checks failed): ${details}`,
    );
  }
  return report;
}
