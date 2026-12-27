import { generateFallbackCss } from './css.js';
import { generateShopifyLiquidSnippet } from './shopify.js';
import {
  FallbackCalculationResult,
  GeneratedBatchFallbackOutput,
  GeneratedFallbackOutput,
  GeneratedInstallGuide,
  GenericFontFamily,
  InstallFrameworkTarget,
  InstallGuideOptions,
  ParsedFontMetrics,
  PreloadLinkDescriptor,
  TipoError,
} from './types.js';

export const INSTALL_TARGETS: readonly InstallFrameworkTarget[] = [
  'html',
  'tailwind',
  'vite',
  'nextjs',
  'shopify',
];

const CLS_VERIFY_SNIPPET = [
  'let cls = 0;',
  'new PerformanceObserver((list) => {',
  '  for (const entry of list.getEntries()) {',
  '    if (!entry.hadRecentInput && entry.value) cls += entry.value;',
  '  }',
  "  console.log('Font-swap CLS:', cls.toFixed(4));",
  "}).observe({ type: 'layout-shift', buffered: true });",
].join('\n');

interface ResolvedInstallContext {
  fontFamily: string;
  slug: string;
  cssVariable: string;
  fontFamilyStack: string;
  tailwindStack: string;
  genericFamily: GenericFontFamily;
  fallbackNames: string[];
  preloadHtml: string;
  preloadLinks: PreloadLinkDescriptor[];
  criticalCss: string;
  primarySrc: string;
  fileName: string;
}

function isGeneratedSingle(
  input: ParsedFontMetrics | GeneratedFallbackOutput | GeneratedBatchFallbackOutput,
): input is GeneratedFallbackOutput {
  return 'primaryFontFaceCss' in input && 'calculation' in input;
}

function isGeneratedBatch(
  input: ParsedFontMetrics | GeneratedFallbackOutput | GeneratedBatchFallbackOutput,
): input is GeneratedBatchFallbackOutput {
  return 'families' in input && 'preloadLinks' in input;
}

function toSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-font'
  );
}

function escapeDoubleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function escapeSingleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function extractFileName(href: string, fallbackSlug: string): string {
  const clean = href.split(/[?#]/)[0] ?? '';
  const parts = clean.split('/').filter(Boolean);
  const last = parts[parts.length - 1];
  return last || `${fallbackSlug}.woff2`;
}

function buildTailwindStack(
  fontFamily: string,
  fallbackFamilyNames: readonly string[],
  genericFamily: GenericFontFamily,
): string {
  return [
    `"${escapeDoubleQuoted(fontFamily)}"`,
    ...fallbackFamilyNames.map((name) => `"${escapeDoubleQuoted(name)}"`),
    genericFamily,
  ].join(', ');
}

function normalizeContext(
  input: ParsedFontMetrics | GeneratedFallbackOutput | GeneratedBatchFallbackOutput,
  options: InstallGuideOptions,
): ResolvedInstallContext {
  if (isGeneratedBatch(input)) {
    const firstFamily = input.families[0];
    if (!firstFamily) {
      throw new TipoError(
        'EMPTY_INPUT',
        'generateInstallSnippets requires at least one font family in batch output.',
      );
    }
    const fontFamily = firstFamily.fontFamily;
    const slug = firstFamily.slug;
    const firstPreload = input.preloadLinks[0];
    const primarySrc = firstPreload?.href ?? `/fonts/${slug}.woff2`;
    const fallbackNames = firstFamily.fallbackCalculations.map(
      (calc: FallbackCalculationResult) => calc.fallback.name,
    );

    return {
      fontFamily,
      slug,
      cssVariable: `--font-${slug}`,
      fontFamilyStack: firstFamily.fontFamilyStack,
      tailwindStack: buildTailwindStack(
        fontFamily,
        firstFamily.fallbackFamilyNames,
        firstFamily.genericFamily,
      ),
      genericFamily: firstFamily.genericFamily,
      fallbackNames,
      preloadHtml: input.preloadHtml,
      preloadLinks: input.preloadLinks,
      criticalCss: input.criticalCss,
      primarySrc,
      fileName: extractFileName(primarySrc, slug),
    };
  }

  const single = isGeneratedSingle(input)
    ? input
    : generateFallbackCss(input, { fallback: options.fallback });

  const fontFamily = single.fontFamily || single.calculation.font.family;
  const slug = toSlug(fontFamily);
  const genericFamily = single.calculation.fallback.genericFamily;
  const fallbackNames = single.fallbackCalculations.map((calc) => calc.fallback.name);

  return {
    fontFamily,
    slug,
    cssVariable: `--font-${slug}`,
    fontFamilyStack: single.fontFamilyStack,
    tailwindStack: buildTailwindStack(fontFamily, single.fallbackFamilyNames, genericFamily),
    genericFamily,
    fallbackNames,
    preloadHtml: single.preloadHtml,
    preloadLinks: [single.preloadLink],
    criticalCss: single.criticalCss,
    primarySrc: single.preloadLink.href,
    fileName: extractFileName(single.preloadLink.href, slug),
  };
}

function formatFallbackOptionLiteral(fallbackNames: readonly string[]): string {
  if (fallbackNames.length <= 1) {
    return `'${escapeSingleQuoted(fallbackNames[0] ?? 'Arial')}'`;
  }
  return `[${fallbackNames.map((name) => `'${escapeSingleQuoted(name)}'`).join(', ')}]`;
}

function stripTrailingSlash(value: string): string {
  return value.endsWith('/') ? value.slice(0, -1) : value;
}

/**
 * Generates copy-paste 3-step website installation snippets (Step 1: host `.woff2`,
 * Step 2: `<link rel="preload">` + `@font-face` overrides, Step 3: `--font-*` CSS
 * variable usage + CLS verification) for Plain HTML, Tailwind v4, Vite, and Next.js.
 */
export function generateInstallSnippets(
  input: ParsedFontMetrics | GeneratedFallbackOutput | GeneratedBatchFallbackOutput,
  options: InstallGuideOptions = {},
): GeneratedInstallGuide {
  const target: InstallFrameworkTarget = options.target ?? 'html';
  if (
    target !== 'html' &&
    target !== 'tailwind' &&
    target !== 'vite' &&
    target !== 'nextjs' &&
    target !== 'shopify'
  ) {
    throw new TipoError(
      'INVALID_OPTION',
      `Unsupported install target "${String(target)}". Expected: ${INSTALL_TARGETS.join(', ')}`,
    );
  }

  const ctx = normalizeContext(input, options);
  const fontsDir = stripTrailingSlash(options.fontsDir?.trim() || 'public/fonts');
  const fallbackCliArg = ctx.fallbackNames.join(',');
  const fallbackJsLiteral = formatFallbackOptionLiteral(ctx.fallbackNames);
  const fontLocalPath = `${fontsDir}/${ctx.fileName}`;
  const defaultCssPath =
    options.cssPath?.trim() || (target === 'html' ? 'styles/fonts.css' : 'src/styles/fonts.css');

  if (target === 'tailwind') {
    const tailwindCss = [
      '@import "tailwindcss";',
      '',
      ctx.criticalCss,
      '',
      '@theme {',
      `  ${ctx.cssVariable}: ${ctx.tailwindStack};`,
      '}',
    ].join('\n');

    return {
      target,
      fontFamily: ctx.fontFamily,
      slug: ctx.slug,
      cssVariable: ctx.cssVariable,
      fontFamilyStack: ctx.fontFamilyStack,
      clsVerifySnippet: CLS_VERIFY_SNIPPET,
      steps: [
        {
          step: 1,
          title: 'Place .woff2 in public/fonts/',
          description:
            'Copy your self-hosted font binary to public/fonts/ and generate Tailwind CSS v4 @theme tokens with Tipo.',
          fileLabel: fontLocalPath,
          language: 'bash',
          code: [
            `mkdir -p ${fontsDir} src/styles`,
            `cp ./path/to/${ctx.fileName} ${fontLocalPath}`,
            '',
            `npx github:roier/tipo ./${fontLocalPath} \\`,
            `  --name "${escapeDoubleQuoted(ctx.fontFamily)}" \\`,
            `  --fallback "${escapeDoubleQuoted(fallbackCliArg)}" \\`,
            `  --src "${ctx.primarySrc}" \\`,
            '  --format tailwind \\',
            `  --out ${defaultCssPath}`,
          ].join('\n'),
        },
        {
          step: 2,
          title: 'Add <link rel="preload"> + @font-face overrides',
          description:
            'Preload the primary font in your HTML <head> with crossorigin="anonymous" and paste the Tipo @font-face + @theme block into your Tailwind entry CSS.',
          fileLabel: 'index.html (<head>)',
          language: 'html',
          code: [
            '<head>',
            `  ${ctx.preloadHtml}`,
            `  <link rel="stylesheet" href="/${defaultCssPath}" />`,
            '</head>',
          ].join('\n'),
          secondaryFileLabel: defaultCssPath,
          secondaryLanguage: 'css',
          secondaryCode: tailwindCss,
        },
        {
          step: 3,
          title: 'Apply --font-* utility & verify CLS ≈ 0.000',
          description:
            'Apply the generated Tailwind font utility class on <body> and verify zero font-swap layout shifts with PerformanceObserver.',
          fileLabel: 'index.html / App.tsx',
          language: 'html',
          code: [
            `<body class="font-${ctx.slug} antialiased">`,
            '  <main>Your zero-CLS content</main>',
            '</body>',
          ].join('\n'),
          secondaryFileLabel: 'CLS Verification (Console)',
          secondaryLanguage: 'ts',
          secondaryCode: CLS_VERIFY_SNIPPET,
        },
      ],
    };
  }

  if (target === 'vite') {
    return {
      target,
      fontFamily: ctx.fontFamily,
      slug: ctx.slug,
      cssVariable: ctx.cssVariable,
      fontFamilyStack: ctx.fontFamilyStack,
      clsVerifySnippet: CLS_VERIFY_SNIPPET,
      steps: [
        {
          step: 1,
          title: 'Place .woff2 in public/fonts/',
          description:
            'Add your font file under public/fonts/ and install Tipo (includes zero-dependency tipo/vite plugin).',
          fileLabel: fontLocalPath,
          language: 'bash',
          code: [
            `mkdir -p ${fontsDir}`,
            `cp ./path/to/${ctx.fileName} ${fontLocalPath}`,
            'npm install github:roier/tipo',
          ].join('\n'),
        },
        {
          step: 2,
          title: 'Wire tipoPlugin + <link rel="preload">',
          description:
            'Register tipoPlugin in vite.config.ts, import virtual:tipo-fonts.css once in your app entry, and preload the primary font in index.html.',
          fileLabel: 'vite.config.ts',
          language: 'ts',
          code: [
            "import { defineConfig } from 'vite';",
            "import { tipoPlugin } from 'tipo/vite';",
            '',
            'export default defineConfig({',
            '  plugins: [',
            '    tipoPlugin({',
            '      fonts: [',
            '        {',
            `          path: '${escapeSingleQuoted(fontLocalPath)}',`,
            `          src: '${escapeSingleQuoted(ctx.primarySrc)}',`,
            `          fontFamily: '${escapeSingleQuoted(ctx.fontFamily)}',`,
            `          fallback: ${fallbackJsLiteral},`,
            '        },',
            '      ],',
            "      format: 'css',",
            '    }),',
            '  ],',
            '});',
          ].join('\n'),
          secondaryFileLabel: 'src/main.ts & index.html',
          secondaryLanguage: 'ts',
          secondaryCode: [
            '// src/main.ts',
            "import 'virtual:tipo-fonts.css';",
            '',
            '// index.html (<head>)',
            `// ${ctx.preloadHtml}`,
          ].join('\n'),
        },
        {
          step: 3,
          title: 'Apply --font-* CSS variable & verify CLS ≈ 0.000',
          description:
            'Reference the generated CSS custom property in your stylesheet and measure swap layout shifts in DevTools.',
          fileLabel: 'src/style.css',
          language: 'css',
          code: ['body {', `  font-family: var(${ctx.cssVariable});`, '}'].join('\n'),
          secondaryFileLabel: 'CLS Verification (Console)',
          secondaryLanguage: 'ts',
          secondaryCode: CLS_VERIFY_SNIPPET,
        },
      ],
    };
  }

  if (target === 'nextjs') {
    const nextGlobalsCss = [
      '@import "tailwindcss";',
      '',
      '@theme {',
      `  ${ctx.cssVariable}: ${ctx.tailwindStack};`,
      '}',
    ].join('\n');

    const nextLayoutTsx = [
      "import type { ReactNode } from 'react';",
      "import fontManifest from '@/styles/fonts.generated.json';",
      "import './globals.css';",
      '',
      'const criticalPreloads = fontManifest.preloadLinks.filter(',
      "  (link) => !link.href.includes('italic'),",
      ');',
      '',
      'export default function RootLayout({ children }: { children: ReactNode }) {',
      '  return (',
      '    <html lang="en">',
      '      <head>',
      '        {criticalPreloads.map((link) => (',
      '          <link',
      '            key={link.href}',
      '            rel={link.rel}',
      '            href={link.href}',
      '            as={link.as}',
      '            type={link.type}',
      '            crossOrigin={link.crossOrigin}',
      '          />',
      '        ))}',
      '        <style',
      '          id="tipo-critical-fonts"',
      '          dangerouslySetInnerHTML={{ __html: fontManifest.criticalCss }}',
      '        />',
      '      </head>',
      `      <body className="font-${ctx.slug} antialiased">{children}</body>`,
      '    </html>',
      '  );',
      '}',
    ].join('\n');

    return {
      target,
      fontFamily: ctx.fontFamily,
      slug: ctx.slug,
      cssVariable: ctx.cssVariable,
      fontFamilyStack: ctx.fontFamilyStack,
      clsVerifySnippet: CLS_VERIFY_SNIPPET,
      steps: [
        {
          step: 1,
          title: 'Place .woff2 in public/fonts/ & emit JSON manifest',
          description:
            'Store your font file in public/fonts/ and generate criticalCss + typed preloadLinks for SSR inlining.',
          fileLabel: fontLocalPath,
          language: 'bash',
          code: [
            `mkdir -p ${fontsDir} src/styles`,
            `cp ./path/to/${ctx.fileName} ${fontLocalPath}`,
            '',
            `npx github:roier/tipo --dir ./${fontsDir} \\`,
            '  --public-base /fonts \\',
            `  --fallback "${escapeDoubleQuoted(fallbackCliArg)}" \\`,
            '  --format tailwind \\',
            '  --json \\',
            '  --out src/styles/fonts.generated.json',
          ].join('\n'),
        },
        {
          step: 2,
          title: 'Inline criticalCss & preloadLinks in app/layout.tsx',
          description:
            'Render criticalPreloads and inline criticalCss in <head> to eliminate CSS waterfalls and duplicate font fetches.',
          fileLabel: 'app/layout.tsx',
          language: 'tsx',
          code: nextLayoutTsx,
          secondaryFileLabel: 'app/globals.css',
          secondaryLanguage: 'css',
          secondaryCode: nextGlobalsCss,
        },
        {
          step: 3,
          title: 'Cache /fonts/* immutably & verify CLS ≈ 0.000',
          description:
            'Serve /fonts/* with immutable 1-year Cache-Control headers and confirm zero layout shift with PerformanceObserver.',
          fileLabel: 'next.config.ts',
          language: 'ts',
          code: [
            "import type { NextConfig } from 'next';",
            '',
            'const nextConfig: NextConfig = {',
            '  async headers() {',
            '    return [',
            '      {',
            "        source: '/fonts/:path*',",
            '        headers: [',
            "          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },",
            '        ],',
            '      },',
            '    ];',
            '  },',
            '};',
            '',
            'export default nextConfig;',
          ].join('\n'),
          secondaryFileLabel: 'CLS Verification (Console)',
          secondaryLanguage: 'ts',
          secondaryCode: CLS_VERIFY_SNIPPET,
        },
      ],
    };
  }

  if (target === 'shopify') {
    const shopifyDir = stripTrailingSlash(options.fontsDir?.trim() || 'assets');
    const shopifyFilePath = `${shopifyDir}/${ctx.fileName}`;
    const snippetPath = options.cssPath?.trim() || 'snippets/tipo-fonts.liquid';
    const liquidOutput = generateShopifyLiquidSnippet(input, {
      fallback: options.fallback,
    });

    const themeLiquidSnippet = [
      '{%- comment -%} layout/theme.liquid (<head>) {%- endcomment -%}',
      '<head>',
      "  {% render 'tipo-fonts' %}",
      '  {{ content_for_header }}',
      '</head>',
    ].join('\n');

    return {
      target,
      fontFamily: ctx.fontFamily,
      slug: ctx.slug,
      cssVariable: ctx.cssVariable,
      fontFamilyStack: ctx.fontFamilyStack,
      clsVerifySnippet: CLS_VERIFY_SNIPPET,
      steps: [
        {
          step: 1,
          title: 'Place .woff2 in assets/ & generate tipo-fonts.liquid',
          description:
            "Copy your self-hosted font binary into your Shopify theme's assets/ directory and emit snippets/tipo-fonts.liquid via Tipo.",
          fileLabel: shopifyFilePath,
          language: 'bash',
          code: [
            `cp ./path/to/${ctx.fileName} ${shopifyFilePath}`,
            '',
            `npx github:roier/tipo ./${shopifyFilePath} \\`,
            `  --name "${escapeDoubleQuoted(ctx.fontFamily)}" \\`,
            `  --fallback "${escapeDoubleQuoted(fallbackCliArg)}" \\`,
            `  --liquid-out ${snippetPath}`,
          ].join('\n'),
        },
        {
          step: 2,
          title: "Render {% render 'tipo-fonts' %} in layout/theme.liquid",
          description:
            "Save the Liquid snippet with {{ '...' | asset_url }} preloads and inline @font-face overrides, then render it inside layout/theme.liquid <head>.",
          fileLabel: snippetPath,
          language: 'liquid',
          code: liquidOutput.snippet,
          secondaryFileLabel: 'layout/theme.liquid (<head>)',
          secondaryLanguage: 'liquid',
          secondaryCode: themeLiquidSnippet,
        },
        {
          step: 3,
          title: 'Apply --font-* CSS variable & verify CLS ≈ 0.000',
          description:
            'Map your Shopify theme typography tokens (e.g. Dawn --font-body-family) or body styles to var(--font-*) and confirm zero layout shift.',
          fileLabel: 'assets/base.css',
          language: 'css',
          code: [
            ':root {',
            `  --font-body-family: var(${ctx.cssVariable});`,
            '}',
            '',
            'body {',
            `  font-family: var(${ctx.cssVariable});`,
            '}',
          ].join('\n'),
          secondaryFileLabel: 'CLS Verification (Console)',
          secondaryLanguage: 'ts',
          secondaryCode: CLS_VERIFY_SNIPPET,
        },
      ],
    };
  }

  // Plain HTML target
  const htmlFontsCss = [
    ctx.criticalCss,
    '',
    ':root {',
    `  ${ctx.cssVariable}: ${ctx.fontFamilyStack};`,
    '}',
  ].join('\n');

  return {
    target: 'html',
    fontFamily: ctx.fontFamily,
    slug: ctx.slug,
    cssVariable: ctx.cssVariable,
    fontFamilyStack: ctx.fontFamilyStack,
    clsVerifySnippet: CLS_VERIFY_SNIPPET,
    steps: [
      {
        step: 1,
        title: 'Place .woff2 in public/fonts/',
        description:
          'Copy your self-hosted font binary to public/fonts/ and generate the zero-CLS stylesheet with Tipo.',
        fileLabel: fontLocalPath,
        language: 'bash',
        code: [
          `mkdir -p ${fontsDir} styles`,
          `cp ./path/to/${ctx.fileName} ${fontLocalPath}`,
          '',
          `npx github:roier/tipo ./${fontLocalPath} \\`,
          `  --name "${escapeDoubleQuoted(ctx.fontFamily)}" \\`,
          `  --fallback "${escapeDoubleQuoted(fallbackCliArg)}" \\`,
          `  --src "${ctx.primarySrc}" \\`,
          `  --out ${defaultCssPath}`,
        ].join('\n'),
      },
      {
        step: 2,
        title: 'Add <link rel="preload"> + @font-face overrides',
        description:
          'Add the preload tag inside <head> before your stylesheet and load the generated @font-face overrides.',
        fileLabel: 'index.html (<head>)',
        language: 'html',
        code: [
          '<head>',
          `  ${ctx.preloadHtml}`,
          `  <link rel="stylesheet" href="/${defaultCssPath}" />`,
          '</head>',
        ].join('\n'),
        secondaryFileLabel: defaultCssPath,
        secondaryLanguage: 'css',
        secondaryCode: htmlFontsCss,
      },
      {
        step: 3,
        title: 'Apply --font-* CSS variable & verify CLS ≈ 0.000',
        description:
          'Use the generated CSS custom property on body/headings and confirm font-swap CLS is ~0.000 in DevTools.',
        fileLabel: 'styles/app.css',
        language: 'css',
        code: ['body {', `  font-family: var(${ctx.cssVariable});`, '}'].join('\n'),
        secondaryFileLabel: 'CLS Verification (Console)',
        secondaryLanguage: 'ts',
        secondaryCode: CLS_VERIFY_SNIPPET,
      },
    ],
  };
}
