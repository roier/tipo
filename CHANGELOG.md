# Changelog

All notable changes to **Tipo** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.7.0] - 2026-12-31

### Added
- **CLI & Programmatic CLS Budget Gate (`evaluateClsBudget`, `assertClsBudget`, `--check`, `--max-cls`, `--min-rating`)**:
  - Added `src/budget.ts` (strict TypeScript, zero Node.js built-ins, exported from `src/index.ts` and `dist/tipo.min.js`) exposing `evaluateClsBudget(input, options)`, `assertClsBudget(input, options)` (throws `TipoError('CLS_BUDGET_EXCEEDED')`), `AUDIT_RATINGS`, and `DEFAULT_CLS_BUDGET` (`maxCls: 2.5`, `minRating: 'good'`), along with typed `ClsBudgetOptions`, `ClsBudgetReport`, `ClsBudgetCheckEntry`, `ClsBudgetViolation`, `ClsBudgetThresholds`, and `ClsBudgetSummary`.
  - Evaluates `ParsedFontMetrics`, `FallbackCalculationResult`, `GeneratedFallbackOutput`, and `GeneratedBatchFallbackOutput` across every OS fallback in a cascade and every font variant, checking `adjustedShiftPercent <= maxCls`, `audit.rating >= minRating`, and optional `maxSizeAdjustSpreadPercent`.
  - Extended `bin/tipo.mjs` with `--check`, `--max-cls <percent>`, and `--min-rating <level>` (`excellent | good | warn`), emitting a detailed budget report to `stderr` (and `"budget"` in `--json` mode) with exit code `1` on budget failure.
- **Reusable GitHub Actions Workflow & CI Guide (`examples/github-action-cls-budget.yml`, `guides/ci-cls-budget.md`)**:
  - Added [`examples/github-action-cls-budget.yml`](./examples/github-action-cls-budget.yml) (`pull_request` / `push` + `workflow_call` reusable job) and [`guides/ci-cls-budget.md`](./guides/ci-cls-budget.md) documenting CLI gating, threshold reference, and programmatic CI assertions.

## [1.6.0] - 2026-12-27

### Added
- **Shopify Liquid Theme Snippet Generator (`generateShopifyLiquidSnippet`) & CLI `--liquid-out`**:
  - Added `src/shopify.ts` (strict TypeScript, zero Node.js built-ins, exported from `src/index.ts` and `dist/tipo.min.js`) exposing `generateShopifyLiquidSnippet(input, options)` along with typed `ShopifyLiquidOptions`, `ShopifyLiquidThemeVariables`, and `GeneratedShopifyLiquidOutput`.
  - Automatically rewrites local font URLs to Shopify's `{{ 'filename.woff2' | asset_url }}` filter (preserving explicit `https://` CDN URLs), selects primary non-italic regular/variable weights per family for `<link rel="preload">` (`preloadPrimaryOnly: true`) to avoid LCP contention, emits inline `<style>` `@font-face` + Tipo fallback overrides, and supports Dawn/Horizon `themeVariables` aliases (`--font-body-family`, `--font-heading-family`).
  - Added `--liquid-out <file>` to `bin/tipo.mjs` for single-font and `--dir` batch theme snippet generation.
- **Shopify Liquid Install Target (`--install shopify`) & Integration Guide (`guides/shopify-liquid.md`)**:
  - Extended `INSTALL_TARGETS` and `generateInstallSnippets()` in `src/install.ts` with `'shopify'` (`assets/`, `snippets/tipo-fonts.liquid`, `{% render 'tipo-fonts' %}` in `layout/theme.liquid`, and `assets/base.css` variables).
  - Added [`guides/shopify-liquid.md`](./guides/shopify-liquid.md) covering Shopify OS 2.0 themes (Dawn, Horizon, custom Liquid), avoiding duplicate font fetches, Dawn variable aliasing, and Chrome DevTools CLS verification.

## [1.5.0] - 2026-12-22

### Added
- **Typed 3-Step Website Install Snippet Generator (`generateInstallSnippets`, `INSTALL_TARGETS`) & `--install` CLI Flag**:
  - Added `src/install.ts` (strict TypeScript, zero Node built-ins, exported from `src/index.ts` and `dist/tipo.min.js`) exposing `generateInstallSnippets(input, { target })` and `INSTALL_TARGETS` (`'html' | 'tailwind' | 'vite' | 'nextjs'`), returning structured `steps` (1. place `.woff2` in `public/fonts/`, 2. `<link rel="preload">` + `@font-face` overrides, 3. `--font-*` variable usage + `PerformanceObserver` CLS verification).
  - Added `--install <target>` (and `--install <target> --json`) to `bin/tipo.mjs` to print framework-ready 3-step instructions straight from any local font binary or `--dir` scan.
- **3-Step Website Installation Guide (`guides/install-in-your-site.md` & `README.md`)**:
  - Added [`guides/install-in-your-site.md`](./guides/install-in-your-site.md) with a copy-paste 3-step walkthrough for Plain HTML, Tailwind CSS v4, Vite (`tipo/vite`), and Next.js App Router, plus Chrome DevTools Slow-3G + `PerformanceObserver` CLS verification instructions.
  - Added a "Install in Your Site in 3 Steps" quickstart section and `--install` CLI docs to [`README.md`](./README.md).
- **Google Fonts to Self-Hosted Zero-CLS Migration Example (`examples/google-fonts-migration.md`)**:
  - Added a complete before/after walkthrough for replacing external `fonts.googleapis.com` / `fonts.gstatic.com` requests with local `.woff2` binaries, batch multi-OS Tipo CLI overrides (`--dir`, `--fallback "SF Pro,Segoe UI,Arial"`, `--preload-out`), optional `unicodeRange` subsets via the programmatic API, immutable `/fonts/*` caching headers, and Chrome DevTools Network + Performance (`layout-shift`) CLS verification.
  - Linked [`examples/google-fonts-migration.md`](./examples/google-fonts-migration.md) from [`README.md`](./README.md) and added `examples` to `package.json` `files`.

## [1.4.0] - 2026-12-14

### Added
- **Typed SSR Preload Descriptors (`PreloadLinkDescriptor`) & `criticalCss` Outputs**:
  - Exported `PreloadLinkDescriptor` and `FontMimeType` from `src/types.ts` and `src/index.ts`.
  - Added `criticalCss` (comment-free primary + adjusted fallback `@font-face` declarations without theme tokens, ready for SSR `<head>` `<style>` inlining) and `preloadLink` (`{ rel: 'preload', href, as: 'font', type, crossOrigin }`) to `GeneratedFallbackOutput`.
  - Added `criticalCss`, deduplicated `preloadLinks: PreloadLinkDescriptor[]`, and per-variant `preloadLink` to `GeneratedBatchFallbackOutput` / `BatchFontVariantOutput` (and CLI `--json` output).
- **SSR Framework Preload & Critical CSS Guide (`guides/ssr-frameworks.md`)**:
  - Documented `<link rel="preload" as="font" crossorigin="anonymous">`, critical `@font-face` inlining, and full Next.js App Router, Remix / React Router v7, and Shopify Hydrogen (`useNonce()` + CSP) integrations, plus a 6-point checklist to prevent duplicate font fetches.

## [1.3.0] - 2026-12-10

### Added
- **Zero-Dependency PostCSS 8 Plugin (`tipo/postcss` / `@roier/tipo/postcss`)**:
  - Added `src/postcss.ts` exposed via `"./postcss"` subpath export (`dist/postcss.mjs`, `dist/postcss.d.ts`, `dist/postcss.d.mts`), sharing `dist/index.mjs` via `esbuild` externalization with zero runtime PostCSS dependency.
  - Expands `@tipo-fonts;` at-rules (configurable via `atRuleName`, or optional `inject: true` prepend mode) into zero-CLS `@font-face` declarations, per-OS fallback overrides, and `:root` / Tailwind CSS v4 `@theme` / Panda CSS tokens, while emitting PostCSS `dependency` and `dir-dependency` messages for watch/HMR rebuilds.
  - Defaults to `groupByFamily: true` (`generateBatchFallbackCss()`) so multi-weight and italic variants share one deduplicated fallback stack.
- **Shared Node Entry Helper (`src/node-entries.ts`) & Vite `groupByFamily` Option**:
  - Extracted shared strict-TS font scanning and stylesheet generation helpers into `src/node-entries.ts` for both `tipo/vite` and `tipo/postcss`.
  - Added `groupByFamily?: boolean` and `fontDisplay` options to `tipoPlugin()` in `src/vite.ts`.
- **Astro & PostCSS Integration Guide (`guides/astro-postcss.md`)**:
  - Added end-to-end documentation for Astro (`tipo/vite` in `astro.config.mjs`, TypeScript `virtual:tipo-fonts.css` declarations, `<link rel="preload">` + `<ClientRouter />` View Transitions) and PostCSS (`tipo/postcss` in `postcss.config.mjs`, `@tipo-fonts;` usage, and CLS verification).

### Changed
- `scripts/build.mjs` now reads the package version dynamically from `package.json` for the CDN banner and prints `dist/postcss.mjs` in the bundle size report table.

## [1.2.0] - 2026-12-02

### Added
- **Expanded Multi-OS Fallback Profiles & Cascades**:
  - Added verified OpenType metric profiles for **`SF Pro`**, **`Segoe UI`**, **`Liberation Sans`**, and **`Noto Sans`** in `src/fallbacks.ts` (bringing built-in system fallbacks to 11), with aliases including `system-ui`, `-apple-system`, `apple-system`, `San Francisco`, `segoe-ui`, `liberation-sans`, and `noto-sans`.
  - Added `resolveFallbackProfiles()` and multi-fallback cascade support across `generateFallbackCss()`, `generateBatchFallbackCss()`, `tipo/vite`, and CLI `--fallback` (e.g. `--fallback 'Arial,"Helvetica Neue"'` or `fallback: ['SF Pro', 'Segoe UI', 'Arial']`), emitting dedicated per-OS adjusted `@font-face` blocks and ordered `font-family` stacks.
- **Batch Directory & Glob Font-Family Grouping Mode**:
  - Added pure, browser/Node-compatible `generateBatchFallbackCss()` in `src/css.ts` (exported from `src/index.ts`) that automatically normalizes family names (stripping GDI legacy weight suffixes), infers weights and italic styles from `OS/2` + `name` tables, selects the highest-coverage regular variant for fallback override math, and emits one unified stylesheet plus deduplicated `<link rel="preload">` manifest.
  - Extended `bin/tipo.mjs` with `-d, --dir <directory>`, multi-file/glob inputs (`tipo ./public/fonts/*.woff2`), `--public-base <url>`, and `--preload-out <file>`.
- **Fallback Visual Audit Report (`audit`)**:
  - Added `audit: FallbackVisualAudit` to `FallbackCalculationResult` and `--json` output with `xHeightRatio`, `capHeightRatio`, `ascentDeltaPercent`, `descentDeltaPercent`, `weightedAdvanceDeltaPercent`, `rating: 'excellent' | 'good' | 'warn'`, and actionable `warnings: string[]` when a chosen fallback deviates excessively (category mismatch, extreme `size-adjust`, optical x-height/cap-height skew, or large vertical baseline delta).
- **Minified Browser CDN Bundle (`dist/tipo.min.js`) & Bundle Size Table**:
  - Updated `scripts/build.mjs` to emit `dist/tipo.min.js` (minified ESM + `globalThis.Tipo`, zero Node.js built-ins) and print a formatted Raw / Gzip (L9) / Brotli (Q11) byte table for `dist/index.mjs`, `dist/tipo.min.js`, and `dist/vite.mjs`.
  - Exposed `"./cdn"` subpath export pointing to `./dist/tipo.min.js` in `package.json` and available via jsDelivr (`https://cdn.jsdelivr.net/gh/roier/tipo@1.2.0/dist/tipo.min.js`).
- **Interactive CLS Swap Benchmark (`examples/cls-benchmark.html`)**:
  - Added a standalone, zero-dependency HTML harness comparing raw system fallback vs. Tipo overrides side by side with live `PerformanceObserver` (`layout-shift`) telemetry and pixel-shift measurements.

## [1.1.0] - 2026-12-02

### Added
- **Variable Font (`fvar`) Axis Parsing**:
  - Parses the OpenType `fvar` table (`axesCount`, `axisSize`, per-axis 4-char `tag` such as `wght`, `wdth`, `opsz`, `slnt`, plus Fixed 16.16 `minValue`, `defaultValue`, `maxValue`, `flags`, and `axisNameID`) across `.ttf`, `.otf`, `.woff`, and `.woff2`.
  - Exposes `variable?: { isVariable: boolean; axes: FontVariationAxis[]; weightRange?: [number, number] }` on `ParsedFontMetrics` and raw `tables.fvar` table metrics.
  - Automatically emits `font-weight: <min> <max>;` in generated `@font-face` rules when a `wght` axis is present and no explicit `fontWeight` / `--weight` override is passed.
- **Language & Charset Weighting (`en-es`, `latin-ext`, `cjk`)**:
  - Added `analyzeFontBuffer()` (alongside `parseFont()`) with `charset?: 'en-es' | 'latin-ext' | 'cjk'` option and CLI `-c, --charset <preset>` flag.
  - Added calibrated character frequency tables (`EN_ES_CHAR_FREQUENCIES`, `LATIN_EXT_CHAR_FREQUENCIES`, `CJK_CHAR_FREQUENCIES`) and charset-calibrated fallback profiles.
  - Included `charset` metadata across `ParsedFontMetrics`, `CharWidthSample`, `FallbackCalculationResult`, `GeneratedFallbackOutput`, and `--json` CLI output.
- **Tailwind CSS v4 & Panda CSS Exporters**:
  - Added `format?: 'css' | 'tailwind' | 'panda'` option in `generateFallbackCss()` and CLI `--format css|tailwind|panda` flag.
  - `'tailwind'` emits `@font-face` rules plus a Tailwind CSS v4 `@theme { --font-<slug>: "<Name>", "<Name> Fallback", ...; }` block ready for `app.css`.
  - `'panda'` emits `@font-face` rules plus a `tokens: { fonts: { <slug>: { value: ['"<Name>"', '"<Name> Fallback"', ...] } } }` snippet ready for `panda.config.ts`.
  - Preserved backwards compatibility for v1.0 legacy binary `FontFormat` overrides and added an explicit `fontFormat` option.
- **Zero-Config Vite Plugin (`tipo/vite` / `@roier/tipo/vite`)**:
  - Added `./vite` subpath export (`dist/vite.mjs` + `dist/vite.d.ts` / `dist/vite.d.mts`) with zero Vite runtime dependency.
  - `tipoPlugin(options)` resolves `virtual:tipo-fonts.css` (configurable `virtualId`), analyzes local `.woff2`/`.woff`/`.ttf`/`.otf` files at build/dev time via `analyzeFontBuffer()` + `generateFallbackCss()`, and invalidates on font file HMR updates.
- **Strict TypeScript Checking**:
  - Extended `npm run typecheck` to strictly check all `src/**/*.ts` (including `src/vite.ts`) and `bin/tipo.mjs` with zero errors.

## [1.0.0] - 2026-12-01

### Added
- Pure-TypeScript OpenType metric extractor for `.ttf`, `.otf`, `.woff` (pure-JS zlib), and `.woff2` (pure-JS Brotli + `hmtx` transform-1 reconstruction) with zero Node.js built-ins in `dist/index.mjs`.
- Exact CSS Fonts Level 4 fallback override calculator (`size-adjust`, `ascent-override`, `descent-override`, `line-gap-override`) and CLS reduction estimator.
- Built-in verified metric profiles for `Arial`, `Helvetica Neue`, `Times New Roman`, `Georgia`, `Roboto`, `Verdana`, and `Courier New`.
- CLI (`bin/tipo.mjs`) with `--fallback`, `--name`, `--src`, `--weight`, `--style`, `--display`, `--out`, `--json`, and `--no-comments`.
