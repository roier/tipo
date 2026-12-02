import { calculateFallbackMetrics } from './metrics.js';
import {
  FallbackCalculationResult,
  FontFormat,
  GenerateCssOptions,
  GeneratedFallbackOutput,
  OutputFormat,
  ParsedFontMetrics,
  TipoError,
} from './types.js';

export const OUTPUT_FORMATS: readonly OutputFormat[] = ['css', 'tailwind', 'panda'];

const FONT_FORMATS = new Set<string>(['ttf', 'otf', 'woff', 'woff2']);

function isCalculationResult(
  input: ParsedFontMetrics | FallbackCalculationResult,
): input is FallbackCalculationResult {
  return 'overrides' in input && 'fallback' in input && 'font' in input;
}

function escapeCssString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function escapeDoubleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function escapeHtmlAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function resolveFormats(
  options: GenerateCssOptions,
  parsedFormat: FontFormat,
): { outputFormat: OutputFormat; binaryFormat: FontFormat } {
  const rawFormat = options.format;
  let outputFormat: OutputFormat = 'css';
  let explicitBinaryFormat: FontFormat | undefined = options.fontFormat;

  if (rawFormat !== undefined) {
    if (rawFormat === 'css' || rawFormat === 'tailwind' || rawFormat === 'panda') {
      outputFormat = rawFormat;
    } else if (FONT_FORMATS.has(rawFormat)) {
      explicitBinaryFormat = explicitBinaryFormat ?? (rawFormat as FontFormat);
    } else {
      throw new TipoError(
        'INVALID_OPTION',
        `Unsupported output format "${String(rawFormat)}". Expected: ${OUTPUT_FORMATS.join(', ')}`,
      );
    }
  }

  const binaryFormat = explicitBinaryFormat ?? inferFormatFromSrc(options.src, parsedFormat);
  return { outputFormat, binaryFormat };
}

function inferFormatFromSrc(src: string | undefined, parsedFormat: FontFormat): FontFormat {
  if (!src) return parsedFormat;
  const clean = src.split(/[?#]/)[0]?.toLowerCase() ?? '';
  if (clean.endsWith('.woff2')) return 'woff2';
  if (clean.endsWith('.woff')) return 'woff';
  if (clean.endsWith('.otf')) return 'otf';
  if (clean.endsWith('.ttf')) return 'ttf';
  return parsedFormat;
}

function toCssFontFormat(format: FontFormat): string {
  switch (format) {
    case 'woff2':
      return 'woff2';
    case 'woff':
      return 'woff';
    case 'otf':
      return 'opentype';
    case 'ttf':
      return 'truetype';
  }
}

function toMimeType(format: FontFormat): string {
  switch (format) {
    case 'woff2':
      return 'font/woff2';
    case 'woff':
      return 'font/woff';
    case 'otf':
      return 'font/otf';
    case 'ttf':
      return 'font/ttf';
  }
}

function toSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-font'
  );
}

function formatPandaKey(slug: string): string {
  return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(slug) ? slug : `'${slug}'`;
}

function resolveDefaultFontWeight(font: ParsedFontMetrics): number | string {
  const weightRange = font.variable?.weightRange;
  if (weightRange) {
    const [minWeight, maxWeight] = weightRange;
    if (minWeight !== maxWeight) {
      return `${minWeight} ${maxWeight}`;
    }
    return minWeight;
  }
  return font.weight;
}

/**
 * Generates production-ready, zero-CLS @font-face CSS (primary + adjusted fallback),
 * font-family stack, theme/token snippets ('css', 'tailwind', 'panda'), and <link rel="preload">.
 */
export function generateFallbackCss(
  fontOrResult: ParsedFontMetrics | FallbackCalculationResult,
  options: GenerateCssOptions = {},
): GeneratedFallbackOutput {
  const calculation = isCalculationResult(fontOrResult)
    ? fontOrResult
    : calculateFallbackMetrics(fontOrResult, options.fallback);

  const { font, fallback, overrides, cls, charset } = calculation;

  const fontFamily = options.fontFamily?.trim() || font.family;
  const fallbackFamilyName = options.fallbackFamilyName?.trim() || `${fontFamily} Fallback`;
  const { outputFormat, binaryFormat: effectiveFormat } = resolveFormats(options, font.format);
  const slug = toSlug(fontFamily);
  const src = options.src?.trim() || `/fonts/${slug}.${effectiveFormat}`;
  const fontWeight = options.fontWeight ?? resolveDefaultFontWeight(font);
  const fontStyle = options.fontStyle ?? font.style;
  const fontDisplay = options.fontDisplay ?? 'swap';
  const genericFamily = options.genericFamily ?? fallback.genericFamily;
  const includeComments = options.includeComments ?? true;
  const crossOrigin = options.crossOrigin === undefined ? 'anonymous' : options.crossOrigin;

  const cssFormat = toCssFontFormat(effectiveFormat);
  const localSrc = fallback.localNames.map((n) => `local('${escapeCssString(n)}')`).join(', ');

  const primaryFontFaceCss = [
    '@font-face {',
    `  font-family: '${escapeCssString(fontFamily)}';`,
    `  src: url('${escapeCssString(src)}') format('${cssFormat}');`,
    `  font-weight: ${fontWeight};`,
    `  font-style: ${fontStyle};`,
    `  font-display: ${fontDisplay};`,
    '}',
  ].join('\n');

  const fallbackFontFaceCss = [
    '@font-face {',
    `  font-family: '${escapeCssString(fallbackFamilyName)}';`,
    `  src: ${localSrc};`,
    `  size-adjust: ${overrides.sizeAdjustPercent};`,
    `  ascent-override: ${overrides.ascentOverridePercent};`,
    `  descent-override: ${overrides.descentOverridePercent};`,
    `  line-gap-override: ${overrides.lineGapOverridePercent};`,
    '}',
  ].join('\n');

  const fontFamilyStack = `'${escapeCssString(fontFamily)}', '${escapeCssString(fallbackFamilyName)}', ${genericFamily}`;
  const cssVarName = `--font-${slug}`;

  const crossOriginAttr = crossOrigin ? ` crossorigin="${escapeHtmlAttr(crossOrigin)}"` : '';
  const preloadHtml = `<link rel="preload" href="${escapeHtmlAttr(src)}" as="font" type="${toMimeType(effectiveFormat)}"${crossOriginAttr}>`;

  const blocks: string[] = [];

  if (includeComments) {
    const variableNote =
      font.variable?.isVariable && font.variable.axes.length > 0
        ? ` | Variable axes: ${font.variable.axes.map((a) => `${a.tag}(${a.minValue}..${a.maxValue})`).join(', ')}`
        : '';
    blocks.push(
      `/* Generated by Tipo — Zero-CLS Font Fallback (${fontFamily} -> ${fallback.name}) */`,
      `/* Metrics: UPM ${font.unitsPerEm}, ascent ${font.ascent}, descent ${font.descent}, lineGap ${font.lineGap} (${font.verticalMetricsSource}, charset ${charset})${variableNote} | Est. CLS reduction: ~${cls.estimatedClsReductionPercent}% */`,
    );
  }

  blocks.push(primaryFontFaceCss, '', fallbackFontFaceCss, '');

  let themeSnippet: string | undefined;

  if (outputFormat === 'tailwind') {
    const tailwindStack = `"${escapeDoubleQuoted(fontFamily)}", "${escapeDoubleQuoted(fallbackFamilyName)}", ${genericFamily}`;
    themeSnippet = ['@theme {', `  ${cssVarName}: ${tailwindStack};`, '}'].join('\n');
    blocks.push(themeSnippet);
  } else if (outputFormat === 'panda') {
    const pandaKey = formatPandaKey(slug);
    const pandaValues = [
      `'"${escapeDoubleQuoted(fontFamily)}"'`,
      `'"${escapeDoubleQuoted(fallbackFamilyName)}"'`,
      `'${genericFamily}'`,
    ].join(', ');
    themeSnippet = [
      'tokens: {',
      '  fonts: {',
      `    ${pandaKey}: {`,
      `      value: [${pandaValues}],`,
      '    },',
      '  },',
      '}',
    ].join('\n');
    if (includeComments) {
      blocks.push('/* Panda CSS theme tokens (panda.config.ts) */');
    }
    blocks.push(themeSnippet);
  } else {
    blocks.push(':root {', `  ${cssVarName}: ${fontFamilyStack};`, '}');
  }

  return {
    format: outputFormat,
    charset,
    calculation,
    css: blocks.join('\n'),
    primaryFontFaceCss,
    fallbackFontFaceCss,
    fontFamilyStack,
    preloadHtml,
    ...(themeSnippet !== undefined ? { themeSnippet } : {}),
  };
}
