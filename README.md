<p align="center">
  <img src="./assets/banner.svg" alt="Tipo — Zero-CLS Font Metric & Fallback CSS Generator" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/roier/tipo/actions/workflows/ci.yml"><img src="https://github.com/roier/tipo/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  &nbsp;
  <a href="https://github.com/roier/tipo/releases"><img src="https://img.shields.io/github/v/release/roier/tipo?label=release" alt="Release" /></a>
  &nbsp;
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT License" /></a>
</p>

<p align="center">
  <a href="https://lab.roier.systems/tipo"><strong>Live Interactive Playground</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://blog.roier.systems/tipo-zero-cls-self-hosted-fonts"><strong>How It Was Built (Engineering Story)</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://lab.roier.systems"><strong>Full Roier Lab Suite</strong></a>
</p>

<h1 align="center">Tipo</h1>

<p align="center">
  <strong>Zero-CLS self-hosted font fallback calculator.</strong><br />
  Extracts real OpenType metrics from <code>.ttf</code>, <code>.otf</code>, <code>.woff</code>, and <code>.woff2</code> binaries to generate exact CSS <code>size-adjust</code>, <code>ascent-override</code>, <code>descent-override</code>, and <code>line-gap-override</code> rules — in the browser or from the CLI.
</p>

<p align="center">
  Drop a font file in the browser at <a href="https://lab.roier.systems/tipo"><strong>lab.roier.systems/tipo</strong></a> or read the engineering deep dive: <a href="https://blog.roier.systems/tipo-zero-cls-self-hosted-fonts"><strong>How Tipo Was Built</strong></a>.
</p>

---

## Install in Your Site in 3 Steps

Get from a raw `.woff2` file to verified `CLS ≈ 0.000` in Plain HTML, Tailwind v4, Vite, or Next.js:

1. **Place `.woff2` in `public/fonts/`** — Self-host your font binary (zero Google Fonts network waterfall).
2. **Add `<link rel="preload">` + generated `@font-face` overrides** — Drop the font at **[lab.roier.systems/tipo](https://lab.roier.systems/tipo)** or run `npx github:roier/tipo ./public/fonts/brand-sans.woff2 --install html|tailwind|vite|nextjs|shopify`.
3. **Apply `--font-*` CSS variables & verify `CLS ≈ 0.000`** — Apply `var(--font-brand-sans)` (or `font-brand-sans` in Tailwind v4) and confirm zero `layout-shift` entries in Chrome DevTools.

Read the complete copy-paste walkthrough in **[`guides/install-in-your-site.md`](./guides/install-in-your-site.md)**.

---

## Why Font Swaps Cause CLS (Before vs. After)

When a self-hosted web font loads with `font-display: swap`, the browser paints text immediately using a system fallback (`Arial`, `Georgia`, `Times New Roman`, etc.) and then swaps in the web font once it finishes downloading.

If the system fallback has a different **average glyph width** or **vertical line-box height** than your web font, the swap causes paragraphs to re-wrap and push everything below them down or up — directly hurting **Cumulative Layout Shift (CLS)** in Core Web Vitals.

| State | Fallback Behavior | Line-Box Height | Horizontal Reflow | Font-Swap CLS |
| --- | --- | --- | --- | --- |
| **Before** (raw fallback) | `font-family: 'Brand Sans', Arial, sans-serif;` | Mismatched ascent/descent shifts every line below | Mismatched character width changes line wrapping | **High** (`0.05 – 0.25+`) |
| **After** (Tipo overrides) | Adjusted `@font-face` with `size-adjust` + vertical overrides | **0.00% delta** — exact ascent, descent & line-gap match | **0.00% avg width delta** — lines wrap identically | **Near-Zero** (`~0.000`) |

---

## How Tipo Computes Exact Overrides

Tipo parses the raw font binary directly (zero server, zero native bindings, zero WASM setup):

1. **Container decoding**:
   - **`.ttf` / `.otf`** — SFNT table directory (`0x00010000`, `OTTO`, `true`, `typ1`, `ttcf`)
   - **`.woff`** — WOFF 1.0 header + pure-JS zlib table decompression
   - **`.woff2`** — WOFF 2.0 header, variable-length table directory, pure-JS Brotli decompression, and `hmtx` transform-1 reconstruction
2. **Real OpenType table extraction**:
   - `head` (`unitsPerEm`), `hhea` (`ascender`, `descender`, `lineGap`, `numberOfHMetrics`), `OS/2` (`sTypoAscender`, `sTypoDescender`, `sTypoLineGap`, `usWinAscent`, `usWinDescent`, `xAvgCharWidth`, `sxHeight`, `sCapHeight`, `fsSelection`), `name`, `maxp`, `post`, and **`fvar`** (variable font variation axes: `wght`, `wdth`, `opsz`, `slnt`, `ital`, etc.)
   - `cmap` (Format 4, 12, 0) + `hmtx` — computes a **charset-weighted average advance width** across selectable language frequency presets (`en-es`, `latin-ext`, `cjk`) instead of relying on OpenType v3's noisy `xAvgCharWidth`.
3. **CSS Fonts Level 4 formula** (matches Next.js `next/font`, Capsize, and Chrome's font-metric override model):

```text
size-adjust       = (webAvgWidth / webUPM) / (fallbackAvgWidth / fallbackUPM)
ascent-override   =  webAscent             / (webUPM * size-adjust)
descent-override  = |webDescent|           / (webUPM * size-adjust)
line-gap-override =  webLineGap            / (webUPM * size-adjust)
```

---

## CLI Usage

Run directly via `npx` with zero global install:

```bash
npx github:roier/tipo ./path/to/Font.woff2 \
  --fallback Arial \
  --name "Brand Sans" \
  --src "/fonts/brand-sans.woff2"
```

### Example Output

```css
/* Generated by Tipo — Zero-CLS Font Fallback (Brand Sans -> Arial) */
/* Metrics: UPM 1000, ascent 970, descent -270, lineGap 0 (os2-typo) | Est. CLS reduction: ~95.8% */
@font-face {
  font-family: 'Brand Sans';
  src: url('/fonts/brand-sans.woff2') format('woff2');
  font-weight: 400;
  font-style: normal;
  font-display: swap;
}

@font-face {
  font-family: 'Brand Sans Fallback';
  src: local('Arial');
  size-adjust: 115.09%;
  ascent-override: 84.28%;
  descent-override: 23.46%;
  line-gap-override: 0%;
}

:root {
  --font-brand-sans: 'Brand Sans', 'Brand Sans Fallback', sans-serif;
}
```

### CLI Options

| Flag | Short | Description |
| --- | --- | --- |
| `--dir <directory>` | `-d` | Scan a directory of `.ttf`/`.otf`/`.woff`/`.woff2` files and group weights/styles by family into one stylesheet |
| `--fallback <list>` | `-f` | System fallback profile or comma-separated multi-OS cascade (e.g. `"SF Pro,Segoe UI,Arial"` or `Arial,"Helvetica Neue"`) |
| `--name <family>` | `-n` | Override the primary `@font-face` `font-family` name |
| `--src <url>` | `-s` | Font URL used in `@font-face` `src` and `<link rel="preload">` |
| `--public-base <url>` | | Public URL prefix for auto-derived `src` in batch/`--dir` mode (default: `/fonts`) |
| `--charset <preset>` | `-c` | Character frequency weighting preset: `en-es` (default), `latin-ext`, or `cjk` |
| `--format <type>` | | Output format: `css` (default), `tailwind` (Tailwind CSS v4 `@theme`), or `panda` (Panda CSS `tokens.fonts`) |
| `--weight <value>` | | Override CSS `font-weight` (defaults to `fvar` `wght` range `<min> <max>` for variable fonts or parsed `OS/2` weight) |
| `--style <value>` | | Override CSS `font-style` (`normal`, `italic`, or `oblique`) |
| `--display <value>` | | CSS `font-display` value (default: `swap`) |
| `--out <file>` | `-o` | Write generated CSS, tokens, or JSON directly to disk |
| `--preload-out <file>` | | Write HTML `<link rel="preload" as="font" ...>` manifest to disk |
| `--liquid-out <file>` | | Write ready-to-render Shopify Liquid snippet (`snippets/tipo-fonts.liquid`) using `asset_url` |
| `--install <target>` | | Print copy-paste 3-step install snippets (`html`, `tailwind`, `vite`, `nextjs`, or `shopify`) |
| `--check` | | Fail with exit code `1` if any font exceeds the CLS budget gate |
| `--max-cls <percent>` | | Max allowed residual shift `%` (`cls.adjustedShiftPercent`, default `2.5`; implies `--check`) |
| `--min-rating <level>` | | Minimum required visual audit rating: `excellent`, `good` (default), or `warn` (implies `--check`) |
| `--json` | | Emit structured JSON with raw metrics, `fvar` axes, charset metadata, overrides, visual `audit` report, CLS estimate, CSS, preload tag, and optional `budget` |
| `--no-comments` | | Omit header metric comments from generated CSS |
| `--help` | `-h` | Display CLI help |

### Multi-OS Fallback Cascades & Batch Directory Grouping

Generate per-OS adjusted `@font-face` fallbacks (`SF Pro` on macOS/iOS, `Segoe UI` on Windows, `Arial` / `Liberation Sans` / `Noto Sans` on Linux/Android) or scan an entire font directory in one command:

```bash
# Multi-OS adjusted fallback cascade
npx github:roier/tipo ./fonts/BrandSans.woff2 \
  --fallback "SF Pro,Segoe UI,Arial" \
  --name "Brand Sans"

# Batch directory grouping + HTML preload manifest
npx github:roier/tipo --dir ./public/fonts \
  --fallback "SF Pro,Segoe UI,Arial" \
  --format tailwind \
  --out ./styles/fonts.css \
  --preload-out ./styles/font-preloads.html

# Glob / multiple positional paths
npx github:roier/tipo ./public/fonts/*.woff2 --out ./styles/fonts.css
```

### Visual Audit Report & CI CLS Budget Gate (`--json`, `--check`)

Every `calculateFallbackMetrics()` result and `--json` payload includes an `audit` object reporting exact per-metric error margins (`xHeightRatio`, `capHeightRatio`, `ascentDeltaPercent`, `descentDeltaPercent`, `weightedAdvanceDeltaPercent`), a visual fidelity `rating` (`'excellent' | 'good' | 'warn'`), and actionable `warnings` when a chosen fallback deviates excessively (category mismatch, extreme `size-adjust`, or optical x-height/cap-height skew).

Enforce font-swap geometry budgets in CI using `--check`, `--max-cls`, and `--min-rating` (exits `1` on breach) or `evaluateClsBudget()` / `assertClsBudget()` in TypeScript:

```bash
npx github:roier/tipo --dir ./public/fonts \
  --fallback "SF Pro,Segoe UI,Arial" \
  --check --max-cls 2.0 --min-rating good
```

See the full walkthrough and reusable GitHub Actions workflow in [`guides/ci-cls-budget.md`](./guides/ci-cls-budget.md) and [`examples/github-action-cls-budget.yml`](./examples/github-action-cls-budget.yml).

### Interactive CLS Swap Benchmark & Migration Guide

- **3-Step Website Install Guide**: Follow [`guides/install-in-your-site.md`](./guides/install-in-your-site.md) (or use the interactive 3-step installer at [lab.roier.systems/tipo](https://lab.roier.systems/tipo)) for Plain HTML, Tailwind v4, Vite, Next.js, and Shopify Liquid copy-paste setups.
- **Shopify Liquid Theme Guide**: Follow [`guides/shopify-liquid.md`](./guides/shopify-liquid.md) (or run `--liquid-out ./snippets/tipo-fonts.liquid`) for Dawn, Horizon, and custom OS 2.0 themes.
- **CLS Swap Benchmark**: Open [`examples/cls-benchmark.html`](./examples/cls-benchmark.html) directly in any browser (zero build, zero external dependencies) to compare a raw system fallback against Tipo overrides side by side with live `PerformanceObserver` (`layout-shift`) telemetry.
- **Google Fonts Migration**: Follow [`examples/google-fonts-migration.md`](./examples/google-fonts-migration.md) to replace `fonts.googleapis.com` stylesheets with self-hosted `.woff2` files, Tipo-generated multi-OS fallback overrides, `unicodeRange` subsets, and Chrome DevTools CLS verification.

---

## Variable Fonts (`fvar`), Charset Weighting & Token Exporters

### Variable Font (`fvar`) Support

Tipo parses the OpenType `fvar` table directly from `.ttf`, `.otf`, `.woff`, and `.woff2` binaries, exposing every variation axis (`wght`, `wdth`, `opsz`, `slnt`, `ital`, etc.) with exact Fixed 16.16 `minValue`, `defaultValue`, and `maxValue` coordinates on `font.variable`.

When a `wght` axis is present and no explicit `--weight` / `fontWeight` override is supplied, Tipo automatically emits the CSS weight range in `@font-face`:

```css
@font-face {
  font-family: 'Brand Variable';
  src: url('/fonts/brand-variable.woff2') format('woff2');
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}
```

### Language & Charset Weighting (`--charset`)

Select the character frequency distribution that matches your product copy:

- **`en-es`** *(default)* — Blended English + Spanish prose including accented vowels (`áéíóúñ`).
- **`latin-ext`** — Pan-European Latin Extended diacritics (German, French, Portuguese, Spanish, Polish) with higher noun capitalization.
- **`cjk`** — Mixed CJK (Han/Kanji, Hiragana, Hangul) + bilingual UI Latin/numeral weighting.

```bash
npx github:roier/tipo ./fonts/BrandSans.woff2 --charset latin-ext --json
```

### Tailwind CSS v4 & Panda CSS Exporters (`--format`)

Generate framework-ready theme tokens alongside your zero-CLS `@font-face` rules:

```bash
# Tailwind CSS v4 (@theme block ready for app.css)
npx github:roier/tipo ./fonts/BrandSans.woff2 --name "Brand Sans" --format tailwind

# Panda CSS (tokens.fonts snippet ready for panda.config.ts)
npx github:roier/tipo ./fonts/BrandSans.woff2 --name "Brand Sans" --format panda
```

**Tailwind CSS v4 output snippet:**

```css
@theme {
  --font-brand-sans: "Brand Sans", "Brand Sans Fallback", sans-serif;
}
```

**Panda CSS output snippet:**

```ts
tokens: {
  fonts: {
    'brand-sans': {
      value: ['"Brand Sans"', '"Brand Sans Fallback"', 'sans-serif'],
    },
  },
}
```

---

## Zero-Config Vite Plugin (`tipo/vite`)

Import the zero-dependency Vite plugin from `tipo/vite` (`@roier/tipo/vite`) to analyze local `.woff2`, `.woff`, `.ttf`, and `.otf` files at dev/build time and expose them as a virtual CSS module (`virtual:tipo-fonts.css`) with HMR support:

```ts
// vite.config.ts
import { defineConfig } from 'vite';
import { tipoPlugin } from 'tipo/vite';

export default defineConfig({
  plugins: [
    tipoPlugin({
      fonts: [
        { path: 'public/fonts/brand-sans.woff2', fontFamily: 'Brand Sans' },
        { path: 'public/fonts/editorial.woff2', fontFamily: 'Editorial', fallback: 'Georgia' },
      ],
      charset: 'en-es',      // 'en-es' | 'latin-ext' | 'cjk'
      format: 'tailwind',    // 'css' | 'tailwind' | 'panda'
    }),
  ],
});
```

Then import the virtual stylesheet once in your app entry:

```ts
// src/main.ts
import 'virtual:tipo-fonts.css';
```

---

## PostCSS Plugin (`tipo/postcss`) & Astro Integration

Import the zero-dependency PostCSS 8 plugin from `tipo/postcss` (`@roier/tipo/postcss`) to expand `@tipo-fonts;` in your CSS entry file into grouped `@font-face` declarations, per-OS fallback overrides, and `:root` or Tailwind v4 `@theme` tokens (with automatic `dependency` / `dir-dependency` watch messages):

```js
// postcss.config.mjs
import { tipoPostcss } from 'tipo/postcss';

export default {
  plugins: [
    tipoPostcss({
      fontsDir: 'public/fonts',
      fallback: ['SF Pro', 'Segoe UI', 'Arial'],
      format: 'tailwind',
    }),
  ],
};
```

```css
/* src/styles/global.css */
@import "tailwindcss";
@tipo-fonts;
```

See the full walkthrough for Astro (`tipo/vite` + `<ClientRouter />` preloads) and PostCSS pipelines in [`guides/astro-postcss.md`](./guides/astro-postcss.md).

---

## SSR Frameworks (Next.js, Remix, Shopify Hydrogen)

Every `generateFallbackCss()` and `generateBatchFallbackCss()` result (and CLI `--json` payload) includes:

- **`criticalCss`**: Comment-free `@font-face` and adjusted fallback rules ready to inline in SSR `<head>` `<style>` tags (including CSP `nonce` support).
- **`preloadLink` / `preloadLinks`**: Typed `PreloadLinkDescriptor` objects (`{ rel: 'preload', href, as: 'font', type, crossOrigin: 'anonymous' }`) ready for Next.js `<link>`, Remix `links()`, and Shopify Hydrogen `links()`.

See [`guides/ssr-frameworks.md`](./guides/ssr-frameworks.md) for copy-paste Next.js App Router, Remix / React Router v7, and Shopify Hydrogen (`useNonce()`) setups plus a 6-point checklist for avoiding duplicate font fetches.

---

## Shopify Liquid Themes (`--liquid-out` & `generateShopifyLiquidSnippet`)

Generate a self-contained `snippets/tipo-fonts.liquid` template using Shopify's `{{ 'file.woff2' | asset_url }}` filter, `<link rel="preload">` for primary weights, inline `@font-face` + fallback overrides, and `:root` `--font-*` tokens:

```bash
npx github:roier/tipo --dir ./assets \
  --fallback "SF Pro,Segoe UI,Arial" \
  --liquid-out ./snippets/tipo-fonts.liquid
```

Then include `{% render 'tipo-fonts' %}` inside `layout/theme.liquid` `<head>`. See the complete Dawn / Horizon walkthrough in [`guides/shopify-liquid.md`](./guides/shopify-liquid.md).

---

## Browser CDN & JavaScript / TypeScript API

Tipo's ESM bundles (`dist/index.mjs` and minified CDN build `dist/tipo.min.js`) have **zero Node.js built-in imports** and run identically in the browser (over `ArrayBuffer` / `Uint8Array`) and in Node.js.

```bash
npm install github:roier/tipo
```

Or import directly from jsDelivr with zero build step:

```html
<script type="module">
  import { analyzeFontBuffer, generateFallbackCss, generateInstallSnippets, generateShopifyLiquidSnippet, evaluateClsBudget } from 'https://cdn.jsdelivr.net/gh/roier/tipo@1.7.0/dist/tipo.min.js';
</script>
```

### Browser Drag-and-Drop Example

```ts
import { analyzeFontBuffer, generateFallbackCss } from 'tipo';

async function handleFontUpload(file: File) {
  const buffer = await file.arrayBuffer();
  const metrics = analyzeFontBuffer(buffer, { charset: 'en-es' });

  const result = generateFallbackCss(metrics, {
    fallback: ['SF Pro', 'Segoe UI', 'Arial'], // single name, comma list, array, or omit for auto
    format: 'css',     // 'css' | 'tailwind' | 'panda'
    src: `/fonts/${file.name}`,
  });

  console.log(result.css);
  console.log(result.criticalCss);
  console.log(result.preloadHtml);
  console.log(result.preloadLink);
  console.log(result.calculation.overrides);
  console.log(result.calculation.audit); // { xHeightRatio, capHeightRatio, rating, warnings }
  console.log(result.calculation.cls);
  console.log(metrics.variable); // { isVariable, axes, weightRange }
}
```

### Node.js Example

```ts
import fs from 'node:fs';
import { analyzeFontBuffer, calculateFallbackMetrics, generateFallbackCss } from 'tipo';

const bytes = fs.readFileSync('./public/fonts/brand-sans.woff2');
const font = analyzeFontBuffer(bytes, { charset: 'latin-ext' });
const calc = calculateFallbackMetrics(font, 'Helvetica Neue');
const output = generateFallbackCss(calc, {
  fontFamily: 'Brand Sans',
  src: '/fonts/brand-sans.woff2',
  format: 'tailwind',
});

console.log(output.fontFamilyStack);
// 'Brand Sans', 'Brand Sans Fallback', sans-serif
```

---

## Supported Font Formats & Built-In Fallbacks

### Formats

| Format | Extension | Browser | Node.js / CLI | Notes |
| --- | --- | --- | --- | --- |
| TrueType | `.ttf` | Yes | Yes | Pure-TS SFNT parser (also handles `.ttc` collections) |
| OpenType CFF | `.otf` | Yes | Yes | Pure-TS `OTTO` SFNT parser |
| WOFF 1.0 | `.woff` | Yes | Yes | Pure-JS zlib table decompression |
| WOFF 2.0 | `.woff2` | Yes | Yes | Pure-JS Brotli decompression + `hmtx` transform-1 decoder |

### Built-In System Fallback Profiles

| Fallback | Category | UPM | Ascent | Descent | Line Gap | Platforms |
| --- | --- | ---: | ---: | ---: | ---: | --- |
| `Arial` | sans-serif | 2048 | 1854 | -434 | 67 | Windows, macOS, iOS, Linux |
| `Helvetica Neue` | sans-serif | 1000 | 952 | -213 | 28 | macOS, iOS |
| `SF Pro` *(aliases: `system-ui`, `-apple-system`, `San Francisco`)* | sans-serif | 2048 | 1980 | -432 | 0 | macOS, iOS, iPadOS |
| `Segoe UI` | sans-serif | 2048 | 2210 | -514 | 0 | Windows |
| `Liberation Sans` | sans-serif | 2048 | 1854 | -434 | 67 | Linux, ChromeOS |
| `Noto Sans` | sans-serif | 1000 | 1069 | -293 | 0 | Linux, Android, ChromeOS |
| `Times New Roman` | serif | 2048 | 1825 | -443 | 87 | Windows, macOS, iOS, Linux |
| `Georgia` | serif | 2048 | 1878 | -449 | 0 | Windows, macOS, iOS |
| `Roboto` | sans-serif | 2048 | 1900 | -500 | 0 | Android, ChromeOS, Linux |
| `Verdana` | sans-serif | 2048 | 2059 | -430 | 0 | Windows, macOS |
| `Courier New` | monospace | 2048 | 1705 | -615 | 0 | Windows, macOS, iOS, Linux |

---

## Development

```bash
npm install
npm run typecheck
npm run build
npm test
```

---

## Part of [Roier Lab](https://lab.roier.systems)

Explore the sibling open-source tools in the **[Roier Lab Suite](https://lab.roier.systems)**:

| Tool | What It Does | Live Demo | GitHub |
| :--- | :--- | :--- | :--- |
| **Tono** | Tactile Web Audio micro-sound UI kit — 1-line CDN + HTML attributes, 0 KB assets | [lab.roier.systems/tono](https://lab.roier.systems/tono) | [roier/tono](https://github.com/roier/tono) |
| **Faro** | Strips legacy JS polyfills from Cloudflare Web Analytics beacon for 100/100 Lighthouse | [lab.roier.systems/faro](https://lab.roier.systems/faro) | [roier/faro](https://github.com/roier/faro) |
| **Axon** | Declarative YAML/JSON interactive isometric architecture diagrams for React | [lab.roier.systems/axon](https://lab.roier.systems/axon) | [roier/axon](https://github.com/roier/axon) |

## Interactive Lab & License

- **Live Browser Tool**: [lab.roier.systems/tipo](https://lab.roier.systems/tipo)
- **Engineering Story**: [How Tipo Was Built](https://blog.roier.systems/tipo-zero-cls-self-hosted-fonts)
- **License**: [MIT](./LICENSE) &copy; 2026 [Roier](https://lab.roier.systems/tipo)
