# Tipo Roadmap

Planned milestones and incremental improvements for **[tipo](https://github.com/roier/tipo)** ([Live Playground](https://lab.roier.systems/tipo) · [Engineering Story](https://blog.roier.systems/tipo-zero-cls-self-hosted-fonts)).

> Every unchecked item below is scoped as a self-contained, testable deliverable that keeps Tipo pure-TypeScript, browser + Node compatible, and accurate to real OpenType binary metrics.

## CI, Font Engine & Metric Accuracy

- [x] **GitHub Actions CI & real font binary regression tests** — Real font binary regression tests, CI-safe test guards, and `.github/workflows/ci.yml` (Node 20 & 22 matrix with Liberation reference fonts running `npm run check`) shipped.
- [x] **Variable font (`fvar`) axis awareness** — Parse OpenType `fvar` tables in `src/parser.ts` to expose variation axes (`wght`, `wdth`, `opsz`, `slnt`), emit CSS `font-weight: <min> <max>` ranges automatically, and report axis coordinates in `--json` output. *(Shipped in `v1.1.0`)*
- [x] **Configurable charset & language weighting (`--charset en-es|latin-ext|cjk`)** — Add selectable character frequency tables in `analyzeFontBuffer()` / `parseFont()` and `bin/tipo.mjs` so Latin-Extended diacritics and CJK/mixed-script typography compute accurate weighted advance widths. *(Shipped in `v1.1.0`)*
- [x] **Expanded system fallback profiles & multi-OS cascades** — Add verified metrics for `SF Pro`, `Segoe UI`, `Liberation Sans`, and `Noto Sans` in `src/fallbacks.ts`, plus support for multi-fallback comma lists (`--fallback Arial,"Helvetica Neue"`) and arrays (`fallback: ["SF Pro", "Segoe UI", "Arial"]`). *(Shipped in `v1.2.0`)*

## Build Plugins, Token Exporters & CLI

- [x] **Tailwind CSS v4 & Panda CSS token exporter (`--format css|tailwind|panda`)** — Extend `src/css.ts` and `bin/tipo.mjs` to emit Tailwind v4 `@theme` font tokens and Panda CSS `tokens.fonts` definitions alongside standard `@font-face` CSS. *(Shipped in `v1.1.0`)*
- [x] **Vite plugin (`@roier/tipo/vite`)** — Ship a zero-config Vite plugin that inspects local `.woff2`/`.woff`/`.ttf`/`.otf` files at build time and exposes a virtual `virtual:tipo-fonts.css` module with precomputed fallback overrides. *(Shipped in `v1.1.0`)*
- [x] **Batch directory & font-family grouping CLI mode** — Support glob/directory inputs (`tipo --dir ./public/fonts --out fonts.css` or `tipo ./public/fonts/*.woff2`) and pure `generateBatchFallbackCss()` that group weights and italic styles into one clean stylesheet and optional `--preload-out` manifest. *(Shipped in `v1.2.0`)*
- [x] **Browser bundle size optimization & jsDelivr ESM CDN build** — Add a minified browser build (`dist/tipo.min.js`) in `scripts/build.mjs` exposed via `"./cdn"` in `package.json`, with raw/gzip/brotli byte tables printed during build. *(Shipped in `v1.2.0`)*

## Guides & Practical Examples

- [x] **3-step website installation guide & interactive playground installer (`guides/install-in-your-site.md`, `README.md`, `lab.roier.systems/tipo`)** — Add a direct "Install in your site in 3 steps" walkthrough (1. place `.woff2` in `public/fonts/`, 2. add `<link rel="preload">` + generated `@font-face` overrides, 3. apply `--font-*` CSS variables and verify `CLS ≈ 0.000`) with copy-paste snippets for plain HTML, Tailwind v4, Vite, and Next.js, plus a matching pre-filled 3-step installer panel in the live playground. *(Shipped in `v1.5.0`)*
- [x] **Google Fonts to self-hosted zero-CLS migration example (`examples/google-fonts-migration.md`)** — Walk through replacing external Google Fonts stylesheets with local `.woff2` files, Tipo-generated fallback overrides, and Chrome DevTools CLS verification. *(Shipped)*
- [x] **Astro & PostCSS integration guide (`guides/astro-postcss.md`)** — Document automating Tipo fallback generation in Astro projects and PostCSS build pipelines, plus ship zero-dependency `tipo/postcss` (`@roier/tipo/postcss`) plugin. *(Shipped in `v1.3.0`)*
- [x] **SSR framework preload & critical CSS guide (`guides/ssr-frameworks.md`)** — Document `<link rel="preload" as="font" crossorigin>`, inlining critical `@font-face` fallback rules in Next.js, Remix, and Shopify Hydrogen, and avoiding duplicate font fetches, plus expose typed `criticalCss` and `preloadLink` / `preloadLinks` (`PreloadLinkDescriptor`) outputs in `generateFallbackCss()`, `generateBatchFallbackCss()`, and `--json`. *(Shipped in `v1.4.0`)*
- [x] **Interactive CLS swap benchmark page (`examples/cls-benchmark.html`)** — Add a standalone, zero-dependency HTML harness comparing raw system fallback vs. Tipo overrides with live `PerformanceObserver` (`layout-shift`) measurements. *(Shipped in `v1.2.0`)*

## API Polish & Releases

- [x] **Fallback visual audit report in `--json` output** — Include per-metric error margins (`xHeightRatio`, `capHeightRatio`, `ascentDeltaPercent`, `descentDeltaPercent`, `weightedAdvanceDeltaPercent`, `rating`) and automated actionable `warnings` when a chosen fallback deviates excessively. *(Shipped in `v1.2.0`)*
- [x] **`CHANGELOG.md` & `v1.1.0` release** — Add `CHANGELOG.md`, align CLI/API documentation in `README.md`, run full `npm run check`, and tag `v1.1.0`. *(Shipped in `v1.1.0`)*

## Platform Adapters, CI Budgets & Ecosystem

- [x] **Shopify Liquid theme snippet generator (`generateShopifyLiquidSnippet`, `--liquid-out`, `--install shopify`, `guides/shopify-liquid.md`)** — Emit ready-to-render `snippets/tipo-fonts.liquid` templates with `{{ 'font.woff2' | asset_url }}` preloads, inline `<style>` `@font-face` + fallback overrides, optional Dawn/Horizon `--font-body-family` / `--font-heading-family` aliases, and a complete Shopify OS 2.0 theme integration guide. *(Shipped in `v1.6.0`)*
- [x] **CLI & programmatic CLS budget gate (`--check`, `--max-cls`)** — Add strict CI exit-code gating (`--max-cls <threshold>`, `--min-rating <rating>`) and a reusable GitHub Action workflow example so teams can fail builds when font-swap geometry diverges. *(Shipped in `v1.7.0`)*
- [ ] **SvelteKit & Nuxt font integration guides (`guides/sveltekit-nuxt.md`)** — Document zero-CLS self-hosted font preloading and `tipo/vite` wiring for SvelteKit (`%sveltekit.head%` + `vite.config.ts`) and Nuxt (`nuxt.config.ts` `app.head` + Vite plugin).
