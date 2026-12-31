import { ClsBudgetOptions, ClsBudgetReport, FallbackAuditRating, FallbackCalculationResult, GeneratedBatchFallbackOutput, GeneratedFallbackOutput, ParsedFontMetrics } from './types.js';
export declare const AUDIT_RATINGS: readonly FallbackAuditRating[];
export declare const DEFAULT_CLS_BUDGET: Readonly<{
    maxCls: number;
    minRating: FallbackAuditRating;
}>;
export type ClsBudgetInput = ParsedFontMetrics | FallbackCalculationResult | GeneratedFallbackOutput | GeneratedBatchFallbackOutput;
/**
 * Evaluates a Tipo font calculation, single CSS output, or batch stylesheet
 * against strict CLS and visual audit budget thresholds for CI gating.
 */
export declare function evaluateClsBudget(input: ClsBudgetInput, options?: ClsBudgetOptions): ClsBudgetReport;
/**
 * Evaluates CLS budget thresholds and throws `TipoError('CLS_BUDGET_EXCEEDED')`
 * if any font/fallback pairing fails the gate.
 */
export declare function assertClsBudget(input: ClsBudgetInput, options?: ClsBudgetOptions): ClsBudgetReport;
