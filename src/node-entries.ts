import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeFontBuffer,
  BatchFontEntry,
  CharsetPreset,
  FallbackInput,
  FontFormat,
  FontStyle,
  generateBatchFallbackCss,
  generateFallbackCss,
  GenericFontFamily,
  OutputFormat,
  TipoError,
} from './index.js';

export const SUPPORTED_FONT_EXTENSIONS: ReadonlySet<string> = new Set([
  '.woff2',
  '.woff',
  '.ttf',
  '.otf',
]);

export interface TipoNodeFontEntry {
  /** Absolute or project-relative path to a local font file (.woff2, .woff, .ttf, .otf) */
  path: string;
  /** Public URL used in @font-face src (defaults to `<publicBase>/<basename>`) */
  src?: string;
  /** Override the primary @font-face font-family name */
  fontFamily?: string;
  /** System fallback font name, cascade, or custom profile (defaults to auto-recommended) */
  fallback?: FallbackInput;
  /** Override the generated fallback @font-face font-family name */
  fallbackFamilyName?: string;
  /** Override CSS font-weight (defaults to variable wght range or parsed weight) */
  fontWeight?: number | string;
  /** Override CSS font-style */
  fontStyle?: FontStyle;
  /** CSS font-display descriptor (defaults to 'swap') */
  fontDisplay?: 'swap' | 'optional' | 'fallback' | 'block' | 'auto';
  /** Trailing generic family in the generated font-family stack */
  genericFamily?: GenericFontFamily;
  /** Character frequency weighting preset for this font */
  charset?: CharsetPreset;
  /** Explicit CSS @font-face binary format override ('ttf' | 'otf' | 'woff' | 'woff2') */
  fontFormat?: FontFormat;
  /** Optional CSS unicode-range descriptor for subsetted web fonts */
  unicodeRange?: string;
}

export interface ResolvedTipoFontEntry {
  absPath: string;
  entry: TipoNodeFontEntry;
}

export interface ResolveTipoFontEntriesOptions {
  fonts?: ReadonlyArray<string | TipoNodeFontEntry>;
  fontsDir?: string;
  root?: string;
}

export interface ResolvedTipoFontScan {
  rootDir: string;
  scanDir: string;
  entries: ResolvedTipoFontEntry[];
  usingDirScan: boolean;
}

export interface BuildTipoStylesheetOptions {
  publicBase?: string;
  format?: OutputFormat;
  charset?: CharsetPreset;
  fallback?: FallbackInput;
  fontDisplay?: 'swap' | 'optional' | 'fallback' | 'block' | 'auto';
  includeComments?: boolean;
  groupByFamily?: boolean;
  pluginLabel?: string;
  emptyComment?: string;
}

export function normalizePublicUrl(base: string, filename: string): string {
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${cleanBase}/${filename}`;
}

export function isSupportedFontFile(filePath: string): boolean {
  return SUPPORTED_FONT_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

/**
 * Resolves explicit font entries or scans a directory for supported font binaries
 * (.woff2, .woff, .ttf, .otf) in deterministic lexicographical order.
 */
export function resolveTipoFontEntries(
  options: ResolveTipoFontEntriesOptions,
): ResolvedTipoFontScan {
  const rootDir = path.resolve(options.root ?? process.cwd());
  const rawFontsDir = options.fontsDir ?? 'public/fonts';
  const scanDir = path.isAbsolute(rawFontsDir)
    ? rawFontsDir
    : path.resolve(rootDir, rawFontsDir);

  if (options.fonts && options.fonts.length > 0) {
    const entries = options.fonts.map((raw) => {
      const entry: TipoNodeFontEntry = typeof raw === 'string' ? { path: raw } : raw;
      const absPath = path.isAbsolute(entry.path)
        ? entry.path
        : path.resolve(rootDir, entry.path);
      return { absPath, entry };
    });
    return { rootDir, scanDir, entries, usingDirScan: false };
  }

  if (!fs.existsSync(scanDir)) {
    return { rootDir, scanDir, entries: [], usingDirScan: true };
  }

  const files = fs
    .readdirSync(scanDir, { withFileTypes: true })
    .filter((dirent) => dirent.isFile() && isSupportedFontFile(dirent.name))
    .map((dirent) => dirent.name)
    .sort((a, b) => a.localeCompare(b));

  const entries = files.map((file) => {
    const absPath = path.join(scanDir, file);
    return { absPath, entry: { path: absPath } };
  });

  return { rootDir, scanDir, entries, usingDirScan: true };
}

/**
 * Reads, analyzes, and formats resolved local font entries into zero-CLS CSS.
 */
export function buildTipoStylesheet(
  entries: ReadonlyArray<ResolvedTipoFontEntry>,
  options: BuildTipoStylesheetOptions = {},
): string {
  const publicBase = options.publicBase ?? '/fonts';
  const defaultFormat: OutputFormat = options.format ?? 'css';
  const defaultCharset: CharsetPreset = options.charset ?? 'en-es';
  const includeComments = options.includeComments ?? true;
  const groupByFamily = options.groupByFamily ?? false;
  const pluginLabel = options.pluginLabel ?? 'Tipo plugin';

  if (entries.length === 0) {
    if (!includeComments) return '';
    return options.emptyComment ?? '/* Tipo: no local font files configured or found in fontsDir */\n';
  }

  if (groupByFamily) {
    const batchEntries: BatchFontEntry[] = entries.map(({ absPath, entry }) => {
      if (!fs.existsSync(absPath)) {
        throw new TipoError('EMPTY_INPUT', `${pluginLabel}: font file not found: ${absPath}`);
      }
      const buffer = fs.readFileSync(absPath);
      const font = analyzeFontBuffer(buffer, {
        charset: entry.charset ?? defaultCharset,
      });
      const fileName = path.basename(absPath);
      const src = entry.src ?? normalizePublicUrl(publicBase, fileName);

      return {
        font,
        fileName,
        src,
        ...(entry.fontFamily !== undefined ? { fontFamily: entry.fontFamily } : {}),
        ...(entry.fallback !== undefined ? { fallback: entry.fallback } : {}),
        ...(entry.fallbackFamilyName !== undefined
          ? { fallbackFamilyName: entry.fallbackFamilyName }
          : {}),
        ...(entry.fontWeight !== undefined ? { fontWeight: entry.fontWeight } : {}),
        ...(entry.fontStyle !== undefined ? { fontStyle: entry.fontStyle } : {}),
        ...(entry.fontDisplay !== undefined ? { fontDisplay: entry.fontDisplay } : {}),
        ...(entry.fontFormat !== undefined ? { fontFormat: entry.fontFormat } : {}),
        ...(entry.unicodeRange !== undefined ? { unicodeRange: entry.unicodeRange } : {}),
      };
    });

    const batch = generateBatchFallbackCss(batchEntries, {
      fallback: options.fallback,
      format: defaultFormat,
      fontDisplay: options.fontDisplay ?? 'swap',
      includeComments,
      publicBase,
    });
    return `${batch.css}\n`;
  }

  const cssBlocks: string[] = [];

  for (const { absPath, entry } of entries) {
    if (!fs.existsSync(absPath)) {
      throw new TipoError('EMPTY_INPUT', `${pluginLabel}: font file not found: ${absPath}`);
    }

    const buffer = fs.readFileSync(absPath);
    const parsed = analyzeFontBuffer(buffer, {
      charset: entry.charset ?? defaultCharset,
    });

    const src = entry.src ?? normalizePublicUrl(publicBase, path.basename(absPath));
    const output = generateFallbackCss(parsed, {
      fontFamily: entry.fontFamily,
      fallback: entry.fallback ?? options.fallback,
      fallbackFamilyName: entry.fallbackFamilyName,
      src,
      format: defaultFormat,
      fontFormat: entry.fontFormat,
      fontWeight: entry.fontWeight,
      fontStyle: entry.fontStyle,
      fontDisplay: entry.fontDisplay ?? options.fontDisplay,
      unicodeRange: entry.unicodeRange,
      genericFamily: entry.genericFamily,
      includeComments,
    });

    cssBlocks.push(output.css);
  }

  return `${cssBlocks.join('\n\n')}\n`;
}
