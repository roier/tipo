# SSR Framework Preload & Critical CSS Guide

Eliminate font-swap layout shifts (`CLS ≈ 0.000`) and avoid duplicate font fetches in Server-Side Rendered (SSR) apps built with **Next.js**, **Remix / React Router v7**, and **Shopify Hydrogen** using **Tipo**.

- **Live Playground**: [lab.roier.systems/tipo](https://lab.roier.systems/tipo)
- **Engineering Story**: [How Tipo Was Built](https://blog.roier.systems/tipo-zero-cls-self-hosted-fonts)
- **CLS Swap Benchmark**: [`examples/cls-benchmark.html`](../examples/cls-benchmark.html)

---

## Why SSR Apps Still Flash or Double-Fetch Fonts

Even with self-hosted `.woff2` files, SSR apps hit two classic pitfalls:

1. **Late `@font-face` discovery**: When `@font-face` and Tipo's `size-adjust` fallback overrides live inside a render-blocking external CSS chunk, the browser cannot discover the font URL until HTML → CSS → font waterfall completes — or worse, renders unadjusted fallback text if styles stream late.
2. **Duplicate font downloads**: Adding `<link rel="preload" as="font">` without `crossorigin="anonymous"` (or with a mismatched URL) forces browsers to fetch the font twice: once via the no-CORS preload bucket and a second time via the CSS `@font-face` CORS anonymous fetch.

Tipo solves both cleanly by outputting:

- **`criticalCss`**: Comment-free `@font-face` rules (primary + adjusted `size-adjust` / `ascent-override` / `descent-override` / `line-gap-override` fallbacks) ready to inline inside `<head>` `<style>` (with CSP `nonce` support).
- **`preloadLinks` / `preloadLink`**: Deduplicated, typed `PreloadLinkDescriptor[]` objects (`{ rel: 'preload', href, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' }`) ready for Next.js `<link>`, Remix `links()`, and Shopify Hydrogen `links()`.
- **`themeSnippet` / `css`**: `:root` custom properties, Tailwind CSS v4 `@theme` tokens, or Panda CSS `tokens.fonts` to keep in your regular stylesheet.

---

## Step 1: Generate Your SSR Font Manifest (`--json`)

Place your self-hosted `.woff2` binaries in `public/fonts/`, then generate a deterministic JSON manifest via the Tipo CLI (either committed or run in `prebuild`):

```bash
npx github:roier/tipo --dir ./public/fonts \
  --public-base /fonts \
  --fallback "SF Pro,Segoe UI,Arial" \
  --format tailwind \
  --json \
  --out ./src/styles/fonts.generated.json
```

What `fonts.generated.json` gives you:

- `criticalCss`: Minimal `@font-face` + fallback override rules to inline in `<head>`.
- `preloadLinks`: Array of `{ rel, href, as, type, crossOrigin }` descriptors for primary above-the-fold fonts.
- `preloadHtml`: Ready-to-paste `<link rel="preload" ...>` HTML tags.
- `themeSnippet`: `@theme { --font-brand-sans: ... }` (or `:root` variables with `--format css`).

> **Rule of thumb on preloading**: Only preload **1–2 above-the-fold weights** (e.g., regular `400` or variable `100 900`). Preloading italic or heavy display weights that only appear below the fold competes with your LCP hero image and JS hydration chunks.

---

## Next.js (App Router)

Inline `criticalCss` and emit `<link rel="preload">` tags directly in `app/layout.tsx`, and keep `--font-*` tokens in `app/globals.css`.

### 1. Emit Preloads & Critical `@font-face` in `app/layout.tsx`

```tsx
// app/layout.tsx
import type { ReactNode } from 'react';
import fontManifest from '@/styles/fonts.generated.json';
import './globals.css';

// Only preload primary above-the-fold weights (e.g. regular or variable woff2)
const criticalPreloads = fontManifest.preloadLinks.filter(
  (link) => !link.href.includes('italic'),
);

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {criticalPreloads.map((link) => (
          <link
            key={link.href}
            rel={link.rel}
            href={link.href}
            as={link.as}
            type={link.type}
            crossOrigin={link.crossOrigin}
          />
        ))}
        <style
          id="tipo-critical-fonts"
          dangerouslySetInnerHTML={{ __html: fontManifest.criticalCss }}
        />
      </head>
      <body className="font-brand-sans antialiased">{children}</body>
    </html>
  );
}
```

### 2. Wire Theme Variables in `app/globals.css` (Avoid Duplicating `@font-face`)

Keep only the `@theme` (or `:root`) token block in `app/globals.css` so the `@font-face` rules are **not** emitted twice in both `<style id="tipo-critical-fonts">` and your compiled CSS bundle:

```css
/* app/globals.css */
@import "tailwindcss";

@theme {
  --font-brand-sans: "Brand Sans", "Brand Sans Fallback (SF Pro)", "Brand Sans Fallback (Segoe UI)", "Brand Sans Fallback (Arial)", sans-serif;
}
```

### 3. Add Immutable Font Caching in `next.config.ts`

```ts
// next.config.ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: '/fonts/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ];
  },
};

export default nextConfig;
```

---

## Remix & React Router v7

Remix and React Router v7 natively support structured `LinkDescriptor` objects from `export const links: LinksFunction`, which match Tipo's `preloadLinks` shape (`rel`, `href`, `as`, `type`, `crossOrigin`) out of the box.

### 1. Export `links` and Inline `criticalCss` in `app/root.tsx`

```tsx
// app/root.tsx
import type { LinksFunction } from '@remix-run/node'; // or 'react-router' in RR v7
import { Links, Meta, Outlet, Scripts, ScrollRestoration } from '@remix-run/react';
import fontManifest from '~/styles/fonts.generated.json';
import appStylesHref from '~/styles/app.css?url';

const criticalPreloads = fontManifest.preloadLinks.filter(
  (link) => !link.href.includes('italic'),
);

export const links: LinksFunction = () => [
  ...criticalPreloads,
  { rel: 'stylesheet', href: appStylesHref },
];

export default function App() {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <style
          id="tipo-critical-fonts"
          dangerouslySetInnerHTML={{ __html: fontManifest.criticalCss }}
        />
        <Links />
      </head>
      <body style={{ fontFamily: 'var(--font-brand-sans)' }}>
        <Outlet />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}
```

> Placing `<style id="tipo-critical-fonts">` before `<Links />` guarantees the adjusted fallback `@font-face` rules are parsed before any external stylesheet loads, keeping first-paint text metrics locked to your web font.

---

## Shopify Hydrogen (Oxygen + Vite + Strict CSP)

Shopify Hydrogen enforces a strict `Content-Security-Policy` with per-request `nonce` tokens via `createContentSecurityPolicy()` and `useNonce()`. You can combine Vite/Node build-time analysis with `generateBatchFallbackCss()` or a pre-generated JSON manifest.

### 1. Inline `criticalCss` with `useNonce()` and Export `links()` in `app/root.tsx`

```tsx
// app/root.tsx
import {
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from 'react-router';
import type { LinksFunction } from 'react-router';
import { useNonce } from '@shopify/hydrogen';
import fontManifest from '~/styles/fonts.generated.json';
import appStyles from '~/styles/app.css?url';

const criticalPreloads = fontManifest.preloadLinks.filter((link) =>
  link.href.endsWith('.woff2') && !link.href.includes('italic'),
);

export const links: LinksFunction = () => [
  ...criticalPreloads,
  { rel: 'stylesheet', href: appStyles },
];

export default function App() {
  const nonce = useNonce();

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <Meta />
        <style
          id="tipo-critical-fonts"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: fontManifest.criticalCss }}
        />
        <Links />
      </head>
      <body>
        <Outlet />
        <ScrollRestoration nonce={nonce} />
        <Scripts nonce={nonce} />
      </body>
    </html>
  );
}
```

### 2. Verify CSP Font Directives (`app/entry.server.tsx`)

Ensure `fontSrc` permits `'self'` (or your Shopify CDN / custom domain) and `styleSrc` receives Hydrogen's nonce automatically:

```ts
// app/entry.server.tsx
const { nonce, header, NonceProvider } = createContentSecurityPolicy({
  shop: {
    checkoutDomain: context.env.PUBLIC_CHECKOUT_DOMAIN,
    storeDomain: context.env.PUBLIC_STORE_DOMAIN,
  },
  fontSrc: ["'self'"],
});
```

---

## Programmatic SSR Generation (Node / Build Script)

If you prefer generating the SSR manifest inside a custom build script with full TypeScript types (`PreloadLinkDescriptor`), import `analyzeFontBuffer` and `generateBatchFallbackCss` directly:

```ts
import fs from 'node:fs';
import {
  analyzeFontBuffer,
  generateBatchFallbackCss,
  type PreloadLinkDescriptor,
} from 'tipo';

const regular = analyzeFontBuffer(fs.readFileSync('./public/fonts/brand-sans-400.woff2'));
const bold = analyzeFontBuffer(fs.readFileSync('./public/fonts/brand-sans-700.woff2'));

const batch = generateBatchFallbackCss(
  [
    { font: regular, src: '/fonts/brand-sans-400.woff2' },
    { font: bold, src: '/fonts/brand-sans-700.woff2' },
  ],
  {
    fallback: ['SF Pro', 'Segoe UI', 'Arial'],
    format: 'tailwind',
    crossOrigin: 'anonymous',
  },
);

const criticalCss: string = batch.criticalCss;
const preloadLinks: PreloadLinkDescriptor[] = batch.preloadLinks;
```

---

## Avoiding Duplicate Font Fetches: 6-Point Checklist

1. **Always set `crossorigin="anonymous"`** (`crossOrigin: 'anonymous'` in React/Remix/Hydrogen): CSS `@font-face` always fetches in CORS mode. A preload without `crossorigin` uses a separate credentialed/no-CORS cache key and triggers **two network requests** for the same `.woff2` file.
2. **Match `href` and `@font-face src` byte-for-byte**: `/fonts/brand.woff2` and `/fonts/brand.woff2?v=1` or `https://cdn.example.com/fonts/brand.woff2` are treated as different URLs by the browser preload cache.
3. **Never emit `@font-face` in both `<style>` and an external `.css` bundle**: Inline `criticalCss` in `<head>` and keep only `:root` / `@theme` CSS custom properties in your external stylesheet (or use `tipo/vite` / `tipo/postcss` without manual `<style>` inlining).
4. **Always include `type="font/woff2"`**: Prevents browsers that do not support a format (or legacy proxies) from speculatively downloading fallback formats.
5. **Do not preload `local()` fallbacks or unused weights**: Tipo's fallback `@font-face` blocks use `src: local(...)` and zero network requests; only preload the 1–2 primary `.woff2` files needed above the fold.
6. **Verify in Chrome DevTools**:
   - Open **Network** → filter by **Font** → reload with **Disable cache** unchecked after priming cache, and once with **Disable cache** checked.
   - Confirm each preloaded `.woff2` appears **exactly once** with initiator `(index)` (HTML document preload) and status `200`.
   - Open **Performance** → throttle to **Fast 3G** → verify **Layout Shifts** during font swap measure `0.000`, or test your metrics in [`examples/cls-benchmark.html`](../examples/cls-benchmark.html).
