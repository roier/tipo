import { recommendFallback, resolveFallbackProfiles } from './fallbacks.js';
import { calculateFallbackMetrics } from './metrics.js';
import {
  BatchFontEntry,
  BatchFontFamilyGroup,
  BatchFontVariantOutput,
  FallbackCalculationResult,
  FallbackInput,
  FontFormat,
  FontMimeType,
  FontStyle,
  GenerateBatchCssOptions,
  GenerateCssOptions,
  GeneratedBatchFallbackOutput,
  GeneratedFallbackOutput,
  GenericFontFamily,
  OutputFormat,
  ParsedFontMetrics,
  PreloadLinkDescriptor,
  TipoError,
} from './types.js';

export const OUTPUT_FORMATS: readonly OutputFormat[] = ['css', 'tailwind', 'panda'];

const FONT_FORMATS = new Set<string>(['ttf', 'otf', 'woff', 'woff2']);

const TRAILING_STYLE_WEIGHT_RE =
  /(?:\s+|-)(?:extra\s*light|ultra\s*light|semi\s*bold|demi\s*bold|extra\s*bold|ultra\s*bold|thin|hairline|light|regular|normal|book|medium|bold|black|heavy|italic|oblique)+$/i;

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

function toMimeType(format: FontFormat): FontMimeType {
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

function normalizeGroupingFamily(font: ParsedFontMetrics): string {
  const raw = (font.tables.name.typographicFamily ?? font.family).trim();
  if (!raw) return 'Custom Font';
  let cleaned = raw;
  // Strip repeated GDI legacy weight/style suffixes (e.g. "Inknut Antiqua SemiBold" -> "Inknut Antiqua")
  for (let i = 0; i < 3; i += 1) {
    const next = cleaned.replace(TRAILING_STYLE_WEIGHT_RE, '').trim();
    if (!next || next === cleaned) break;
    cleaned = next;
  }
  return cleaned || raw;
}

function resolveCalculationsForFont(
  font: ParsedFontMetrics,
  fallbackInput: FallbackInput | undefined,
): FallbackCalculationResult[] {
  if (fallbackInput === undefined) {
    return [calculateFallbackMetrics(font, recommendFallback(font))];
  }
  const profiles = resolveFallbackProfiles(fallbackInput);
  return profiles.map((profile) => calculateFallbackMetrics(font, profile));
}

function buildFallbackFaceName(
  baseFallbackName: string,
  profileName: string,
  totalFallbacks: number,
): string {
  return totalFallbacks === 1 ? baseFallbackName : `${baseFallbackName} (${profileName})`;
}

function renderPrimaryFontFace(params: {
  fontFamily: string;
  src: string;
  cssFormat: string;
  fontWeight: number | string;
  fontStyle: FontStyle;
  fontDisplay: string;
  unicodeRange?: string;
}): string {
  const lines = [
    '@font-face {',
    `  font-family: '${escapeCssString(params.fontFamily)}';`,
    `  src: url('${escapeCssString(params.src)}') format('${params.cssFormat}');`,
    `  font-weight: ${params.fontWeight};`,
    `  font-style: ${params.fontStyle};`,
    `  font-display: ${params.fontDisplay};`,
  ];
  if (params.unicodeRange && params.unicodeRange.trim().length > 0) {
    lines.push(`  unicode-range: ${params.unicodeRange.trim()};`);
  }
  lines.push('}');
  return lines.join('\n');
}

function renderFallbackFontFaces(
  calculations: readonly FallbackCalculationResult[],
  baseFallbackName: string,
): { fallbackFamilyNames: string[]; fallbackFontFaceCss: string } {
  const fallbackFamilyNames: string[] = [];
  const faces: string[] = [];

  for (const calc of calculations) {
    const faceName = buildFallbackFaceName(
      baseFallbackName,
      calc.fallback.name,
      calculations.length,
    );
    fallbackFamilyNames.push(faceName);
    const localSrc = calc.fallback.localNames
      .map((n) => `local('${escapeCssString(n)}')`)
      .join(', ');

    faces.push(
      [
        '@font-face {',
        `  font-family: '${escapeCssString(faceName)}';`,
        `  src: ${localSrc};`,
        `  size-adjust: ${calc.overrides.sizeAdjustPercent};`,
        `  ascent-override: ${calc.overrides.ascentOverridePercent};`,
        `  descent-override: ${calc.overrides.descentOverridePercent};`,
        `  line-gap-override: ${calc.overrides.lineGapOverridePercent};`,
        '}',
      ].join('\n'),
    );
  }

  return {
    fallbackFamilyNames,
    fallbackFontFaceCss: faces.join('\n\n'),
  };
}

function buildFontFamilyStack(
  fontFamily: string,
  fallbackFamilyNames: readonly string[],
  genericFamily: GenericFontFamily,
): string {
  return [
    `'${escapeCssString(fontFamily)}'`,
    ...fallbackFamilyNames.map((name) => `'${escapeCssString(name)}'`),
    genericFamily,
  ].join(', ');
}

function buildPreloadLinkDescriptor(
  src: string,
  effectiveFormat: FontFormat,
  crossOrigin: 'anonymous' | 'use-credentials' | false,
): PreloadLinkDescriptor {
  return {
    rel: 'preload',
    href: src,
    as: 'font',
    type: toMimeType(effectiveFormat),
    ...(crossOrigin ? { crossOrigin } : {}),
  };
}

function buildPreloadHtml(descriptor: PreloadLinkDescriptor): string {
  const crossOriginAttr = descriptor.crossOrigin
    ? ` crossorigin="${escapeHtmlAttr(descriptor.crossOrigin)}"`
    : '';
  return `<link rel="preload" href="${escapeHtmlAttr(descriptor.href)}" as="${descriptor.as}" type="${descriptor.type}"${crossOriginAttr}>`;
}

function renderUnifiedThemeBlock(
  outputFormat: OutputFormat,
  items: ReadonlyArray<{
    slug: string;
    fontFamily: string;
    fallbackFamilyNames: readonly string[];
    genericFamily: GenericFontFamily;
    fontFamilyStack: string;
  }>,
): { cssBlock: string; themeSnippet?: string } {
  if (outputFormat === 'tailwind') {
    const lines = items.map((item) => {
      const tailwindStack = [
        `"${escapeDoubleQuoted(item.fontFamily)}"`,
        ...item.fallbackFamilyNames.map((name) => `"${escapeDoubleQuoted(name)}"`),
        item.genericFamily,
      ].join(', ');
      return `  --font-${item.slug}: ${tailwindStack};`;
    });
    const themeSnippet = ['@theme {', ...lines, '}'].join('\n');
    return { cssBlock: themeSnippet, themeSnippet };
  }

  if (outputFormat === 'panda') {
    const entries = items.map((item) => {
      const pandaKey = formatPandaKey(item.slug);
      const pandaValues = [
        `'"${escapeDoubleQuoted(item.fontFamily)}"'`,
        ...item.fallbackFamilyNames.map((name) => `'"${escapeDoubleQuoted(name)}"'`),
        `'${item.genericFamily}'`,
      ].join(', ');
      return [`    ${pandaKey}: {`, `      value: [${pandaValues}],`, '    },'].join('\n');
    });
    const themeSnippet = ['tokens: {', '  fonts: {', ...entries, '  },', '}'].join('\n');
    return { cssBlock: themeSnippet, themeSnippet };
  }

  const rootLines = items.map((item) => `  --font-${item.slug}: ${item.fontFamilyStack};`);
  return {
    cssBlock: [':root {', ...rootLines, '}'].join('\n'),
  };
}

/**
 * Generates production-ready, zero-CLS @font-face CSS (primary + adjusted single or multi-OS fallback),
 * font-family stack, theme/token snippets ('css', 'tailwind', 'panda'), and <link rel="preload">.
 */
export function generateFallbackCss(
  fontOrResult: ParsedFontMetrics | FallbackCalculationResult,
  options: GenerateCssOptions = {},
): GeneratedFallbackOutput {
  const fallbackCalculations: FallbackCalculationResult[] = isCalculationResult(fontOrResult)
    ? [fontOrResult]
    : resolveCalculationsForFont(fontOrResult, options.fallback);

  const calculation = fallbackCalculations[0];
  if (!calculation) {
    throw new TipoError('UNKNOWN_FALLBACK', 'Unable to resolve any fallback profile.');
  }

  const { font, fallback, cls, charset } = calculation;

  const fontFamily = options.fontFamily?.trim() || font.family;
  const baseFallbackName = options.fallbackFamilyName?.trim() || `${fontFamily} Fallback`;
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

  const primaryFontFaceCss = renderPrimaryFontFace({
    fontFamily,
    src,
    cssFormat,
    fontWeight,
    fontStyle,
    fontDisplay,
    unicodeRange: options.unicodeRange,
  });

  const { fallbackFamilyNames, fallbackFontFaceCss } = renderFallbackFontFaces(
    fallbackCalculations,
    baseFallbackName,
  );

  const fontFamilyStack = buildFontFamilyStack(fontFamily, fallbackFamilyNames, genericFamily);
  const preloadLink = buildPreloadLinkDescriptor(src, effectiveFormat, crossOrigin);
  const preloadHtml = buildPreloadHtml(preloadLink);
  const criticalCss = `${primaryFontFaceCss}\n\n${fallbackFontFaceCss}`;

  const blocks: string[] = [];

  if (includeComments) {
    const variableNote =
      font.variable?.isVariable && font.variable.axes.length > 0
        ? ` | Variable axes: ${font.variable.axes.map((a) => `${a.tag}(${a.minValue}..${a.maxValue})`).join(', ')}`
        : '';
    const fallbackLabel = fallbackCalculations.map((c) => c.fallback.name).join(' -> ');
    blocks.push(
      `/* Generated by Tipo — Zero-CLS Font Fallback (${fontFamily} -> ${fallbackLabel}) */`,
      `/* Metrics: UPM ${font.unitsPerEm}, ascent ${font.ascent}, descent ${font.descent}, lineGap ${font.lineGap} (${font.verticalMetricsSource}, charset ${charset})${variableNote} | Est. CLS reduction: ~${cls.estimatedClsReductionPercent}% */`,
    );
  }

  blocks.push(primaryFontFaceCss, '', fallbackFontFaceCss, '');

  const { cssBlock, themeSnippet } = renderUnifiedThemeBlock(outputFormat, [
    { slug, fontFamily, fallbackFamilyNames, genericFamily, fontFamilyStack },
  ]);

  if (outputFormat === 'panda' && includeComments) {
    blocks.push('/* Panda CSS theme tokens (panda.config.ts) */');
  }
  blocks.push(cssBlock);

  return {
    format: outputFormat,
    charset,
    fontFamily,
    calculation,
    fallbackCalculations,
    fallbackFamilyNames,
    css: blocks.join('\n'),
    criticalCss,
    primaryFontFaceCss,
    fallbackFontFaceCss,
    fontFamilyStack,
    preloadHtml,
    preloadLink,
    ...(themeSnippet !== undefined ? { themeSnippet } : {}),
  };
}

function numericSortWeight(weight: number | string): number {
  if (typeof weight === 'number') return weight;
  const match = /^\s*(\d+)/.exec(weight);
  return match ? Number(match[1]) : 400;
}

function styleSortRank(style: FontStyle): number {
  if (style === 'normal') return 0;
  if (style === 'italic') return 1;
  return 2;
}

function pickRepresentativeEntry(
  items: ReadonlyArray<{
    entry: BatchFontEntry;
    fontWeight: number | string;
    fontStyle: FontStyle;
  }>,
): { entry: BatchFontEntry; fontWeight: number | string; fontStyle: FontStyle } {
  let best = items[0]!;
  let bestScore = Number.NEGATIVE_INFINITY;

  for (const item of items) {
    const isNormal = item.fontStyle === 'normal' ? 1000 : 0;
    const coverageScore = item.entry.font.charWidthSample.coverage * 500;
    const weightDistance = Math.abs(numericSortWeight(item.fontWeight) - 400);
    const weightScore = Math.max(0, 200 - weightDistance);
    const score = isNormal + coverageScore + weightScore;
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  return best;
}

/**
 * Pure batch generator that groups multiple parsed font binaries by normalized font-family
 * (inferring weight/style from OpenType OS/2 + name tables), emits a single unified stylesheet
 * with deduplicated per-family fallback overrides (supporting multi-OS cascades), and produces
 * a consolidated HTML `<link rel="preload">` manifest.
 */
export function generateBatchFallbackCss(
  entries: ReadonlyArray<BatchFontEntry>,
  options: GenerateBatchCssOptions = {},
): GeneratedBatchFallbackOutput {
  if (entries.length === 0) {
    throw new TipoError('EMPTY_INPUT', 'generateBatchFallbackCss requires at least one font entry.');
  }

  const outputFormat: OutputFormat = options.format ?? 'css';
  if (outputFormat !== 'css' && outputFormat !== 'tailwind' && outputFormat !== 'panda') {
    throw new TipoError(
      'INVALID_OPTION',
      `Unsupported output format "${String(outputFormat)}". Expected: ${OUTPUT_FORMATS.join(', ')}`,
    );
  }

  const defaultDisplay = options.fontDisplay ?? 'swap';
  const includeComments = options.includeComments ?? true;
  const crossOrigin = options.crossOrigin === undefined ? 'anonymous' : options.crossOrigin;
  const rawPublicBase = options.publicBase ?? '/fonts';
  const publicBase = rawPublicBase.endsWith('/') ? rawPublicBase.slice(0, -1) : rawPublicBase;

  interface PreparedItem {
    entry: BatchFontEntry;
    fontFamily: string;
    slug: string;
    src: string;
    effectiveFormat: FontFormat;
    fontWeight: number | string;
    fontStyle: FontStyle;
    fontDisplay: string;
  }

  const grouped = new Map<string, PreparedItem[]>();

  for (const entry of entries) {
    const fontFamily = entry.fontFamily?.trim() || normalizeGroupingFamily(entry.font);
    const slug = toSlug(fontFamily);
    const effectiveFormat = entry.fontFormat ?? inferFormatFromSrc(entry.src ?? entry.fileName, entry.font.format);
    const fontWeight = entry.fontWeight ?? resolveDefaultFontWeight(entry.font);
    const fontStyle = entry.fontStyle ?? entry.font.style;
    const fontDisplay = entry.fontDisplay ?? defaultDisplay;
    const derivedFile =
      entry.fileName?.trim() ||
      `${slug}-${String(fontWeight).replace(/\s+/g, '-')}-${fontStyle}.${effectiveFormat}`;
    const src = entry.src?.trim() || `${publicBase}/${derivedFile}`;

    const groupKey = fontFamily.toLowerCase();
    const list = grouped.get(groupKey);
    const item: PreparedItem = {
      entry,
      fontFamily,
      slug,
      src,
      effectiveFormat,
      fontWeight,
      fontStyle,
      fontDisplay,
    };
    if (list) {
      list.push(item);
    } else {
      grouped.set(groupKey, [item]);
    }
  }

  const sortedGroupKeys = [...grouped.keys()].sort((a, b) => a.localeCompare(b));
  const families: BatchFontFamilyGroup[] = [];
  const allPreloadTags: string[] = [];
  const allPreloadLinks: PreloadLinkDescriptor[] = [];
  const seenPreloadHrefs = new Set<string>();
  const familyCssSections: string[] = [];
  const criticalCssSections: string[] = [];

  for (const key of sortedGroupKeys) {
    const items = grouped.get(key)!;
    items.sort((a, b) => {
      const styleDiff = styleSortRank(a.fontStyle) - styleSortRank(b.fontStyle);
      if (styleDiff !== 0) return styleDiff;
      const weightDiff = numericSortWeight(a.fontWeight) - numericSortWeight(b.fontWeight);
      if (weightDiff !== 0) return weightDiff;
      return a.src.localeCompare(b.src);
    });

    const representative = pickRepresentativeEntry(items);
    const fontFamily = items[0]!.fontFamily;
    const slug = items[0]!.slug;
    const fallbackInput = representative.entry.fallback ?? options.fallback;
    const fallbackCalculations = resolveCalculationsForFont(
      representative.entry.font,
      fallbackInput,
    );
    const primaryCalculation = fallbackCalculations[0]!;
    const genericFamily = primaryCalculation.fallback.genericFamily;
    const baseFallbackName =
      representative.entry.fallbackFamilyName?.trim() || `${fontFamily} Fallback`;

    const { fallbackFamilyNames, fallbackFontFaceCss } = renderFallbackFontFaces(
      fallbackCalculations,
      baseFallbackName,
    );
    const fontFamilyStack = buildFontFamilyStack(fontFamily, fallbackFamilyNames, genericFamily);

    const variants: BatchFontVariantOutput[] = [];
    const familyPreloads: string[] = [];
    const variantFaces: string[] = [];

    for (const item of items) {
      const primaryFontFaceCss = renderPrimaryFontFace({
        fontFamily,
        src: item.src,
        cssFormat: toCssFontFormat(item.effectiveFormat),
        fontWeight: item.fontWeight,
        fontStyle: item.fontStyle,
        fontDisplay: item.fontDisplay,
        unicodeRange: item.entry.unicodeRange,
      });

      const preloadLink = buildPreloadLinkDescriptor(item.src, item.effectiveFormat, crossOrigin);
      const preloadTag = buildPreloadHtml(preloadLink);
      const variantCalc = calculateFallbackMetrics(
        item.entry.font,
        primaryCalculation.fallback,
      );

      variants.push({
        ...(item.entry.fileName ? { fileName: item.entry.fileName } : {}),
        src: item.src,
        fontFamily,
        fontWeight: item.fontWeight,
        fontStyle: item.fontStyle,
        ...(item.entry.unicodeRange ? { unicodeRange: item.entry.unicodeRange } : {}),
        primaryFontFaceCss,
        preloadHtml: preloadTag,
        preloadLink,
        calculation: variantCalc,
      });

      variantFaces.push(primaryFontFaceCss);
      familyPreloads.push(preloadTag);
      if (!seenPreloadHrefs.has(item.src)) {
        seenPreloadHrefs.add(item.src);
        allPreloadTags.push(preloadTag);
        allPreloadLinks.push(preloadLink);
      }
    }

    const sectionLines: string[] = [];
    if (includeComments) {
      const fallbackLabel = fallbackCalculations.map((c) => c.fallback.name).join(' -> ');
      const repFont = representative.entry.font;
      sectionLines.push(
        `/* ${fontFamily} (${variants.length} ${variants.length === 1 ? 'variant' : 'variants'} -> ${fallbackLabel}) */`,
        `/* Metrics: UPM ${repFont.unitsPerEm}, ascent ${repFont.ascent}, descent ${repFont.descent}, lineGap ${repFont.lineGap} (${repFont.verticalMetricsSource}, charset ${repFont.charset}) | Est. CLS reduction: ~${primaryCalculation.cls.estimatedClsReductionPercent}% */`,
      );
    }
    const criticalFamilyCss = `${variantFaces.join('\n\n')}\n\n${fallbackFontFaceCss}`;
    criticalCssSections.push(criticalFamilyCss);
    sectionLines.push(criticalFamilyCss);
    const familyCss = sectionLines.join('\n');
    familyCssSections.push(familyCss);

    families.push({
      fontFamily,
      slug,
      fallbackFamilyNames,
      genericFamily,
      fontFamilyStack,
      calculation: primaryCalculation,
      fallbackCalculations,
      fallbackFontFaceCss,
      variants,
      preloadHtml: familyPreloads,
      css: familyCss,
    });
  }

  const { cssBlock, themeSnippet } = renderUnifiedThemeBlock(
    outputFormat,
    families.map((f) => ({
      slug: f.slug,
      fontFamily: f.fontFamily,
      fallbackFamilyNames: f.fallbackFamilyNames,
      genericFamily: f.genericFamily,
      fontFamilyStack: f.fontFamilyStack,
    })),
  );

  const stylesheetBlocks: string[] = [];
  if (includeComments) {
    stylesheetBlocks.push(
      `/* Generated by Tipo — Batch Zero-CLS Stylesheet (${families.length} ${families.length === 1 ? 'family' : 'families'}, ${entries.length} ${entries.length === 1 ? 'font' : 'fonts'}) */`,
      '',
    );
  }
  stylesheetBlocks.push(familyCssSections.join('\n\n'), '');
  if (outputFormat === 'panda' && includeComments) {
    stylesheetBlocks.push('/* Panda CSS theme tokens (panda.config.ts) */');
  }
  stylesheetBlocks.push(cssBlock);

  return {
    format: outputFormat,
    totalFonts: entries.length,
    families,
    css: stylesheetBlocks.join('\n'),
    criticalCss: criticalCssSections.join('\n\n'),
    preloadHtml: allPreloadTags.join('\n'),
    preloadLinks: allPreloadLinks,
    ...(themeSnippet !== undefined ? { themeSnippet } : {}),
  };
}
