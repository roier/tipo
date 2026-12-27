import { generateFallbackCss } from './css.js';
import {
  BatchFontFamilyGroup,
  BatchFontVariantOutput,
  GeneratedBatchFallbackOutput,
  GeneratedFallbackOutput,
  GeneratedShopifyLiquidOutput,
  ParsedFontMetrics,
  PreloadLinkDescriptor,
  ShopifyLiquidOptions,
  TipoError,
} from './types.js';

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

function isRemoteOrDataUrl(href: string): boolean {
  return /^(?:https?:)?\/\//i.test(href) || href.startsWith('data:');
}

function toSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-font'
  );
}

function extractAssetFilename(href: string, fallbackSlug: string): string {
  const clean = href.split(/[?#]/)[0] ?? '';
  const parts = clean.split('/').filter(Boolean);
  const last = parts[parts.length - 1];
  return last || `${fallbackSlug}.woff2`;
}

function escapeCssSingleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function escapeLiquidSingleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function escapeLiquidDoubleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function escapeHtmlAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function normalizeCssVarName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('--') ? trimmed : `--${trimmed}`;
}

function formatCssFontUrl(
  rawSrc: string,
  assetFilename: string,
  useAssetUrl: boolean,
): string {
  if (useAssetUrl && !isRemoteOrDataUrl(rawSrc)) {
    return `{{ "${escapeLiquidDoubleQuoted(assetFilename)}" | asset_url }}`;
  }
  return escapeCssSingleQuoted(rawSrc);
}

function formatHtmlPreloadHref(
  rawHref: string,
  assetFilename: string,
  useAssetUrl: boolean,
): string {
  if (useAssetUrl && !isRemoteOrDataUrl(rawHref)) {
    return `{{ '${escapeLiquidSingleQuoted(assetFilename)}' | asset_url }}`;
  }
  return escapeHtmlAttr(rawHref);
}

function rewritePrimaryFontFaceSrc(
  primaryFontFaceCss: string,
  rawSrc: string,
  assetFilename: string,
  useAssetUrl: boolean,
): string {
  if (!useAssetUrl || isRemoteOrDataUrl(rawSrc)) {
    return primaryFontFaceCss;
  }
  const originalUrlToken = `url('${escapeCssSingleQuoted(rawSrc)}')`;
  const liquidUrlToken = `url('${formatCssFontUrl(rawSrc, assetFilename, true)}')`;
  return primaryFontFaceCss.replace(originalUrlToken, liquidUrlToken);
}

function renderPreloadTag(
  descriptor: PreloadLinkDescriptor,
  assetFilename: string,
  useAssetUrl: boolean,
): string {
  const href = formatHtmlPreloadHref(descriptor.href, assetFilename, useAssetUrl);
  const crossOriginAttr = descriptor.crossOrigin
    ? ` crossorigin="${escapeHtmlAttr(descriptor.crossOrigin)}"`
    : '';
  return `<link rel="preload" href="${href}" as="${descriptor.as}" type="${descriptor.type}"${crossOriginAttr}>`;
}

function parseNumericWeight(weight: number | string): number | null {
  if (typeof weight === 'number' && Number.isFinite(weight)) {
    return weight;
  }
  const text = String(weight).trim();
  const rangeParts = text.split(/\s+/);
  if (rangeParts.length === 2) {
    const min = Number(rangeParts[0]);
    const max = Number(rangeParts[1]);
    if (Number.isFinite(min) && Number.isFinite(max)) {
      return min <= 400 && max >= 400 ? 400 : min;
    }
  }
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function selectPrimaryVariant(
  family: BatchFontFamilyGroup,
): BatchFontVariantOutput | undefined {
  if (family.variants.length === 0) return undefined;
  const normalVariants = family.variants.filter((v) => v.fontStyle === 'normal');
  const pool = normalVariants.length > 0 ? normalVariants : family.variants;

  let best = pool[0];
  let bestScore = Number.POSITIVE_INFINITY;

  for (const variant of pool) {
    const numeric = parseNumericWeight(variant.fontWeight);
    const score = numeric !== null ? Math.abs(numeric - 400) : 1000;
    if (score < bestScore) {
      bestScore = score;
      best = variant;
    }
  }

  return best;
}

/**
 * Generates a ready-to-render Shopify Liquid font snippet (`snippets/tipo-fonts.liquid`)
 * with `{{ 'file.woff2' | asset_url }}` preloads, inline `<style>` `@font-face` +
 * Tipo fallback overrides (`size-adjust`, `ascent-override`, `descent-override`,
 * `line-gap-override`), and `:root` CSS variables.
 */
export function generateShopifyLiquidSnippet(
  input: ParsedFontMetrics | GeneratedFallbackOutput | GeneratedBatchFallbackOutput,
  options: ShopifyLiquidOptions = {},
): GeneratedShopifyLiquidOutput {
  const useAssetUrl = options.useAssetUrl ?? true;
  const preloadPrimaryOnly = options.preloadPrimaryOnly ?? true;
  const includeComments = options.includeComments ?? true;

  const assetFiles: string[] = [];
  const seenAssetFiles = new Set<string>();
  const preloadAssets: string[] = [];
  const seenPreloadHrefs = new Set<string>();
  const preloadTags: string[] = [];
  const fontFaceBlocks: string[] = [];
  const fontVariables: Record<string, string> = {};
  const orderedSlugs: string[] = [];

  const recordAsset = (filename: string): void => {
    if (!seenAssetFiles.has(filename)) {
      seenAssetFiles.add(filename);
      assetFiles.push(filename);
    }
  };

  const recordPreload = (
    descriptor: PreloadLinkDescriptor,
    filename: string,
  ): void => {
    if (seenPreloadHrefs.has(descriptor.href)) return;
    seenPreloadHrefs.add(descriptor.href);
    preloadAssets.push(filename);
    preloadTags.push(renderPreloadTag(descriptor, filename, useAssetUrl));
  };

  if (isGeneratedBatch(input)) {
    if (input.families.length === 0) {
      throw new TipoError(
        'EMPTY_INPUT',
        'generateShopifyLiquidSnippet requires at least one font family in batch output.',
      );
    }

    for (const family of input.families) {
      const cssVar = `--font-${family.slug}`;
      fontVariables[cssVar] = family.fontFamilyStack;
      orderedSlugs.push(family.slug);

      for (const variant of family.variants) {
        const filename = variant.fileName ?? extractAssetFilename(variant.src, family.slug);
        recordAsset(filename);
        fontFaceBlocks.push(
          rewritePrimaryFontFaceSrc(
            variant.primaryFontFaceCss,
            variant.src,
            filename,
            useAssetUrl,
          ),
        );
      }

      fontFaceBlocks.push(family.fallbackFontFaceCss);

      if (preloadPrimaryOnly) {
        const primary = selectPrimaryVariant(family);
        if (primary) {
          const filename = primary.fileName ?? extractAssetFilename(primary.src, family.slug);
          recordPreload(primary.preloadLink, filename);
        }
      } else {
        for (const variant of family.variants) {
          const filename = variant.fileName ?? extractAssetFilename(variant.src, family.slug);
          recordPreload(variant.preloadLink, filename);
        }
      }
    }
  } else {
    const single = isGeneratedSingle(input)
      ? input
      : generateFallbackCss(input, { fallback: options.fallback });

    const fontFamily = single.fontFamily || single.calculation.font.family;
    const slug = toSlug(fontFamily);
    const filename = extractAssetFilename(single.preloadLink.href, slug);
    const cssVar = `--font-${slug}`;

    fontVariables[cssVar] = single.fontFamilyStack;
    orderedSlugs.push(slug);
    recordAsset(filename);
    recordPreload(single.preloadLink, filename);

    fontFaceBlocks.push(
      rewritePrimaryFontFaceSrc(
        single.primaryFontFaceCss,
        single.preloadLink.href,
        filename,
        useAssetUrl,
      ),
    );
    fontFaceBlocks.push(single.fallbackFontFaceCss);
  }

  const rootVarLines = Object.entries(fontVariables).map(
    ([varName, stack]) => `  ${varName}: ${stack};`,
  );

  const primarySlug = orderedSlugs[0];
  const headingSlug = orderedSlugs[1] ?? primarySlug;

  if (options.themeVariables?.body && primarySlug) {
    const bodyVar = normalizeCssVarName(options.themeVariables.body);
    if (bodyVar && !(bodyVar in fontVariables)) {
      const value = `var(--font-${primarySlug})`;
      fontVariables[bodyVar] = value;
      rootVarLines.push(`  ${bodyVar}: ${value};`);
    }
  }

  if (options.themeVariables?.heading && headingSlug) {
    const headingVar = normalizeCssVarName(options.themeVariables.heading);
    if (headingVar && !(headingVar in fontVariables)) {
      const value = `var(--font-${headingSlug})`;
      fontVariables[headingVar] = value;
      rootVarLines.push(`  ${headingVar}: ${value};`);
    }
  }

  const rootBlock = [':root {', ...rootVarLines, '}'].join('\n');
  const styleBlock = ['<style>', [...fontFaceBlocks, rootBlock].join('\n\n'), '</style>'].join(
    '\n',
  );
  const preloadLiquid = preloadTags.join('\n');

  const sections: string[] = [];
  if (includeComments) {
    sections.push(
      [
        '{%- comment -%}',
        '  Generated by Tipo — Zero-CLS Shopify Liquid Font Snippet',
        '  1. Upload referenced font files to your theme assets/ directory',
        "  2. Render {% render 'tipo-fonts' %} inside layout/theme.liquid <head>",
        '  3. Apply var(--font-*) in assets/base.css — https://lab.roier.systems/tipo',
        '{%- endcomment -%}',
      ].join('\n'),
    );
  }
  if (preloadLiquid) {
    sections.push(preloadLiquid);
  }
  sections.push(styleBlock);

  return {
    snippet: sections.join('\n'),
    preloadLiquid,
    styleBlock,
    assetFiles,
    preloadAssets,
    fontVariables,
  };
}
