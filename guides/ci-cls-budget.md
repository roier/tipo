# CI & Programmatic CLS Budget Gate Guide

Fail builds automatically when self-hosted web fonts or chosen system fallbacks diverge beyond your geometry budget using **Tipo**'s `--check`, `--max-cls`, and `--min-rating` CLI gate or programmatic `evaluateClsBudget()` / `assertClsBudget()` API.

- **Live Playground**: [lab.roier.systems/tipo](https://lab.roier.systems/tipo)
- **Engineering Story**: [How Tipo Was Built](https://blog.roier.systems/tipo-zero-cls-self-hosted-fonts)
- **Reusable GitHub Actions Workflow**: [`examples/github-action-cls-budget.yml`](../examples/github-action-cls-budget.yml)
- **Interactive CLS Swap Benchmark**: [`examples/cls-benchmark.html`](../examples/cls-benchmark.html)

---

## Why Gate Font Geometry in CI?

A single swapped display font or mismatched system fallback (for example, pairing a condensed font with `Arial` or a monospace font with `SF Pro`) can push residual swap shift above safe thresholds or introduce severe `x-height` / `cap-height` jumps.

With Tipo's budget gate in CI:

- **Zero browser or headless Chromium required**: Tipo inspects the real OpenType binary tables (`head`, `hhea`, `OS/2`, `cmap`, `hmtx`, `fvar`) in milliseconds.
- **Per-OS cascade aware**: Every OS fallback in `--fallback "SF Pro,Segoe UI,Arial"` and every weight/italic variant is checked.
- **Clear exit-code gating**: Exits `0` when all checks pass and `1` with actionable violation details when any check exceeds `--max-cls` or falls below `--min-rating`.

---

## CLI Usage (`--check`, `--max-cls`, `--min-rating`)

```bash
# Default budget gate: maxCls <= 2.5%, minRating >= good
npx github:roier/tipo --dir ./public/fonts --check

# Strict budget for a multi-OS fallback cascade (output CSS + fail on breach)
npx github:roier/tipo --dir ./public/fonts \
  --fallback "SF Pro,Segoe UI,Arial" \
  --check \
  --max-cls 2.0 \
  --min-rating good \
  --out ./styles/fonts.css

# Machine-readable JSON report (includes "budget": { passed, summary, checks, failures })
npx github:roier/tipo ./public/fonts/brand-sans.woff2 \
  --fallback Arial \
  --max-cls 1.5 \
  --min-rating excellent \
  --json
```

> **Note:** Passing `--max-cls` or `--min-rating` automatically enables `--check` exit-code gating.

### Threshold Reference

| Flag | Default | Description |
| --- | --- | --- |
| `--check` | `false` | Enables exit-code gating (`1` on failure, `0` on pass) |
| `--max-cls <percent>` | `2.5` | Maximum allowed `cls.adjustedShiftPercent` (residual font-swap geometry shift in percentage points) |
| `--min-rating <level>` | `good` | Minimum required `audit.rating` (`excellent` > `good` > `warn`) |

---

## GitHub Actions Setup

Copy [`examples/github-action-cls-budget.yml`](../examples/github-action-cls-budget.yml) into `.github/workflows/font-cls-budget.yml`, or invoke it as a reusable workflow:

```yaml
jobs:
  font-cls-gate:
    uses: ./.github/workflows/font-cls-budget.yml
    with:
      fonts-dir: public/fonts
      fallback: 'SF Pro,Segoe UI,Arial'
      max-cls: '2.0'
      min-rating: 'good'
```

---

## Programmatic TypeScript API (`evaluateClsBudget` & `assertClsBudget`)

Both functions have zero Node.js built-ins and work in build scripts, Vite/PostCSS hooks, and browser tools:

```ts
import fs from 'node:fs';
import {
  analyzeFontBuffer,
  assertClsBudget,
  evaluateClsBudget,
  generateBatchFallbackCss,
} from 'tipo';

const entries = ['brand-sans-400.woff2', 'brand-sans-700.woff2'].map((fileName) => ({
  fileName,
  font: analyzeFontBuffer(fs.readFileSync(`./public/fonts/${fileName}`)),
}));

const batch = generateBatchFallbackCss(entries, {
  fallback: ['SF Pro', 'Segoe UI', 'Arial'],
});

// 1. Inspect non-throwing structured report
const report = evaluateClsBudget(batch, {
  maxCls: 2.0,
  minRating: 'good',
  maxSizeAdjustSpreadPercent: 25,
});

if (!report.passed) {
  console.error(report.failures);
}

// 2. Or throw TipoError('CLS_BUDGET_EXCEEDED') directly in CI scripts
assertClsBudget(batch, { maxCls: 2.0, minRating: 'good' });
```
