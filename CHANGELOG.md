# Changelog

All notable changes to **Tipo** are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
