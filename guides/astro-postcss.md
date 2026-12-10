# Astro & PostCSS Integration Guide

Automate zero-CLS `@font-face` generation and system fallback metric overrides (`size-adjust`, `ascent-override`, `descent-override`, `line-gap-override`) inside **Astro** projects and **PostCSS** build pipelines using **Tipo**.

- **Live Playground**: [lab.roier.systems/tipo](https://lab.roier.systems/tipo)
- **Engineering Story**: [How Tipo Was Built](https://blog.roier.systems/tipo-zero-cls-self-hosted-fonts)
- **CLS Swap Benchmark**: [`examples/cls-benchmark.html`](../examples/cls-benchmark.html)

---

## Install Tipo

```bash
npm install github:roier/tipo
```

Place your self-hosted `.woff2` (or `.woff`, `.ttf`, `.otf`) binaries in `public/fonts/`:

```text
public/
  fonts/
    brand-sans-400.woff2
    brand-sans-700.woff2
    editorial-serif-400.woff2
```

---

## Option A: Astro + Vite Plugin (`tipo/vite`)

Astro uses Vite under the hood, so `tipo/vite` works with zero extra dependencies and supports HMR when local font files change.

### 1. Register `tipoPlugin` in `astro.config.mjs`

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';
import { tipoPlugin } from 'tipo/vite';

export default defineConfig({
  vite: {
    plugins: [
      tipoPlugin({
        fontsDir: 'public/fonts',
        publicBase: '/fonts',
        fallback: ['SF Pro', 'Segoe UI', 'Arial'],
        charset: 'en-es',
        format: 'tailwind', // 'css' | 'tailwind' | 'panda'
        groupByFamily: true,
      }),
    ],
  },
});
```

> Setting `groupByFamily: true` groups multi-weight/italic variants (e.g., 400 normal + 700 bold) under a single shared `@font-face` fallback stack so each family only computes and emits fallback rules once.

### 2. Import the virtual stylesheet in your Astro layout

```astro
---
// src/layouts/BaseLayout.astro
import 'virtual:tipo-fonts.css';
---

<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <link
      rel="preload"
      href="/fonts/brand-sans-400.woff2"
      as="font"
      type="font/woff2"
      crossorigin="anonymous"
    />
  </head>
  <body style="font-family: var(--font-brand-sans);">
    <slot />
  </body>
</html>
```

### 3. Declare the virtual module for TypeScript (`src/env.d.ts`)

```ts
/// <reference types="astro/client" />

declare module 'virtual:tipo-fonts.css' {
  const css: string;
  export default css;
}
```

---

## Option B: PostCSS Plugin (`tipo/postcss`)

Use `tipo/postcss` when you want Tipo's `@font-face` rules, fallback overrides, and `@theme` / `:root` variables expanded directly inside your CSS entry file — compatible with **Astro**, **Next.js**, **SvelteKit**, **Eleventy**, **Vite**, and standalone **PostCSS CLI**.

### 1. Add `tipoPostcss` to `postcss.config.mjs`

```js
// postcss.config.mjs
import { tipoPostcss } from 'tipo/postcss';

export default {
  plugins: [
    tipoPostcss({
      fontsDir: 'public/fonts',
      publicBase: '/fonts',
      fallback: ['SF Pro', 'Segoe UI', 'Arial'],
      charset: 'en-es',
      format: 'css', // use 'tailwind' when pairing with Tailwind CSS v4
    }),
  ],
};
```

### 2. Place `@tipo-fonts;` in your main stylesheet

```css
/* src/styles/global.css */
@tipo-fonts;

body {
  font-family: var(--font-brand-sans);
}
```

At build time, `tipo/postcss` replaces `@tipo-fonts;` with:

1. Primary `@font-face` declarations for every local font binary (including automatic `font-weight: <min> <max>` ranges for `fvar` variable fonts).
2. Per-OS adjusted fallback `@font-face` declarations (`SF Pro` on macOS/iOS, `Segoe UI` on Windows, `Arial` on Linux/Android) with exact `size-adjust`, `ascent-override`, `descent-override`, and `line-gap-override`.
3. `:root` custom properties (`--font-<family-slug>`) or Tailwind CSS v4 `@theme` tokens (`format: 'tailwind'`).
4. PostCSS `dependency` and `dir-dependency` watch messages so dev servers automatically rebuild when `.woff2` files are added or updated.

### Explicit Per-Font Configuration (Mixed Serif + Sans Families)

When a site mixes serif headings and sans-serif body copy, pass explicit entries so each family pairs with the right system fallback:

```js
// postcss.config.mjs
import { tipoPostcss } from 'tipo/postcss';

export default {
  plugins: [
    tipoPostcss({
      format: 'tailwind',
      fonts: [
        {
          path: 'public/fonts/brand-sans-var.woff2',
          fontFamily: 'Brand Sans',
          fallback: ['SF Pro', 'Segoe UI', 'Arial'],
        },
        {
          path: 'public/fonts/editorial-serif.woff2',
          fontFamily: 'Editorial Serif',
          fallback: ['Georgia', 'Times New Roman'],
        },
      ],
    }),
  ],
};
```

And in `src/styles/global.css`:

```css
@import "tailwindcss";
@tipo-fonts;
```

### PostCSS Options Reference

| Option | Default | Description |
| --- | --- | --- |
| `fonts` | `undefined` | Explicit list of font file paths or `{ path, src, fontFamily, fallback, charset, fontWeight, fontStyle, fontDisplay, unicodeRange }` objects |
| `fontsDir` | `'public/fonts'` | Directory scanned for `.woff2`, `.woff`, `.ttf`, `.otf` when `fonts` is omitted |
| `publicBase` | `'/fonts'` | URL prefix used when `src` is auto-derived from filenames |
| `root` | `process.cwd()` | Base directory for resolving relative paths |
| `atRuleName` | `'tipo-fonts'` | CSS at-rule replaced by generated rules (`@tipo-fonts;`) |
| `inject` | `false` | When `true`, prepends generated CSS to stylesheets even without `@tipo-fonts;` |
| `groupByFamily` | `true` | Groups weights/styles by normalized family via `generateBatchFallbackCss()` |
| `format` | `'css'` | `'css'` (`:root` variables), `'tailwind'` (`@theme`), or `'panda'` (`tokens.fonts`) |
| `charset` | `'en-es'` | Character frequency preset: `'en-es'`, `'latin-ext'`, or `'cjk'` |
| `fallback` | auto | Fallback profile name, comma-separated string, or OS array cascade |
| `fontDisplay` | `'swap'` | Default CSS `font-display` descriptor |
| `includeComments` | `true` | Emit metric and estimated CLS reduction header comments |

---

## Preloading & Astro View Transitions (`<ClientRouter />`)

1. **Preload only above-the-fold primary weights**: Generate an HTML manifest once with the CLI and keep only the primary regular/variable `.woff2` files in `<head>`:

   ```bash
   npx github:roier/tipo --dir ./public/fonts --preload-out ./font-preloads.html
   ```

2. **Always include `crossorigin="anonymous"`** on `<link rel="preload" as="font">`: Fonts are always fetched in CORS mode; omitting `crossorigin` causes browsers to download the font twice.
3. **Avoid `is:inline` style duplication with `<ClientRouter />`**: Keep `@tipo-fonts;` or `import 'virtual:tipo-fonts.css'` in your shared layout's bundled stylesheet rather than inlining duplicate `<style>` tags per route.

---

## Verifying `CLS ≈ 0.000`

1. Build and preview your Astro app (`npm run build && npm run preview`).
2. Open Chrome DevTools → **Network** → throttle to **Fast 3G** and check **Disable cache**.
3. Open **Performance** → record a hard reload → inspect **Layout Shifts** in the timeline.
4. Confirm font swap produces `0.000` layout shift, or open [`examples/cls-benchmark.html`](../examples/cls-benchmark.html) for a live side-by-side `PerformanceObserver` comparison.
