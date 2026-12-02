# Tipo Roadmap

Planned milestones and incremental improvements for **[tipo](https://github.com/roier/tipo)** ([Live Playground](https://lab.roier.systems/tipo) · [Engineering Story](https://blog.roier.systems/tipo-zero-cls-self-hosted-fonts)).

> Every unchecked item below is scoped as a self-contained, testable deliverable that keeps Tipo pure-TypeScript, browser + Node compatible, and accurate to real OpenType binary metrics.

## CI, Font Engine & Metric Accuracy

- [ ] **GitHub Actions CI & real font binary regression tests** — Add `.github/workflows/ci.yml` running `npm run check` (`typecheck`, `build`, `test`) and expand `test/tipo.test.mjs` with real open-license `.ttf`, `.otf`, `.woff`, and `.woff2` fixtures verifying exact override calculations.
- [x] **Variable font (`fvar`) axis awareness** — Parse OpenType `fvar` tables in `src/parser.ts` to expose variation axes (`wght`, `wdth`, `opsz`, `slnt`), emit CSS `font-weight: <min> <max>` ranges automatically, and report axis coordinates in `--json` output. *(Shipped in `v1.1.0`)*
- [x] **Configurable charset & language weighting (`--charset en-es|latin-ext|cjk`)** — Add selectable character frequency tables in `analyzeFontBuffer()` / `parseFont()` and `bin/tipo.mjs` so Latin-Extended diacritics and CJK/mixed-script typography compute accurate weighted advance widths. *(Shipped in `v1.1.0`)*
- [ ] **Expanded system fallback profiles & multi-OS cascades** — Add verified metrics for `SF Pro`, `Segoe UI`, `Liberation Sans`, and `Noto Sans` in `src/fallbacks.ts`, plus support for multi-fallback comma lists (`--fallback Arial,"Helvetica Neue"`).

## Build Plugins, Token Exporters & CLI

- [x] **Tailwind CSS v4 & Panda CSS token exporter (`--format css|tailwind|panda`)** — Extend `src/css.ts` and `bin/tipo.mjs` to emit Tailwind v4 `@theme` font tokens and Panda CSS `tokens.fonts` definitions alongside standard `@font-face` CSS. *(Shipped in `v1.1.0`)*
- [x] **Vite plugin (`@roier/tipo/vite`)** — Ship a zero-config Vite plugin that inspects local `.woff2`/`.woff`/`.ttf`/`.otf` files at build time and exposes a virtual `virtual:tipo-fonts.css` module with precomputed fallback overrides. *(Shipped in `v1.1.0`)*
- [ ] **Batch directory & font-family grouping CLI mode** — Support glob/directory inputs (`tipo ./public/fonts/*.woff2 --out fonts.css`) that group weights and italic styles into one clean stylesheet and optional preload manifest.
- [ ] **Browser bundle size optimization & jsDelivr UMD/ESM build** — Add a minified browser build (`dist/tipo.min.js`) in `scripts/build.mjs`, optimize `brotli`/`fflate` tree-shaking footprint, and add a CI bundle-size report.

## Guides & Practical Examples

- [ ] **Google Fonts to self-hosted zero-CLS migration example (`examples/google-fonts-migration.md`)** — Walk through replacing external Google Fonts stylesheets with local `.woff2` files, Tipo-generated fallback overrides, and Chrome DevTools CLS verification.
- [ ] **Astro & PostCSS integration guide (`guides/astro-postcss.md`)** — Document automating Tipo fallback generation in Astro projects and PostCSS build pipelines.
- [ ] **SSR framework preload & critical CSS guide (`guides/ssr-frameworks.md`)** — Document `<link rel="preload" as="font" crossorigin>`, inlining critical `@font-face` fallback rules in Next.js, Remix, and Shopify Hydrogen, and avoiding duplicate font fetches.
- [ ] **Interactive CLS swap benchmark page (`examples/cls-benchmark.html`)** — Add a minimal HTML harness comparing raw system fallback vs. Tipo overrides with live `PerformanceObserver` layout-shift measurements.

## API Polish & Releases

- [ ] **Fallback visual audit report in `--json` output** — Include per-metric error margins (x-height ratio, cap-height ratio, ascent/descent delta, weighted advance delta) and automated warnings when a chosen fallback deviates excessively.
- [x] **`CHANGELOG.md` & `v1.1.0` release** — Add `CHANGELOG.md`, align CLI/API documentation in `README.md`, run full `npm run check`, and tag `v1.1.0`. *(Shipped in `v1.1.0`)*
