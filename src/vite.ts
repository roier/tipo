import fs from 'node:fs';
import path from 'node:path';
import {
  analyzeFontBuffer,
  CharsetPreset,
  FallbackFontName,
  FallbackFontProfile,
  FontStyle,
  generateFallbackCss,
  GenericFontFamily,
  OutputFormat,
  TipoError,
} from './index.js';

const SUPPORTED_FONT_EXTENSIONS = new Set(['.woff2', '.woff', '.ttf', '.otf']);

export interface TipoViteFontEntry {
  /** Absolute or project-relative path to a local font file (.woff2, .woff, .ttf, .otf) */
  path: string;
  /** Public URL used in @font-face src (defaults to `<publicBase>/<basename>`) */
  src?: string;
  /** Override the primary @font-face font-family name */
  fontFamily?: string;
  /** System fallback font name or custom profile (defaults to auto-recommended) */
  fallback?: FallbackFontName | FallbackFontProfile | (string & {});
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
}

export interface TipoVitePluginOptions {
  /**
   * Local font files to analyze at build/dev time. Each entry can be a file path string
   * or a detailed TipoViteFontEntry config object. When omitted, scans `fontsDir`.
   */
  fonts?: ReadonlyArray<string | TipoViteFontEntry>;
  /**
   * Directory to auto-scan for .woff2/.woff/.ttf/.otf files when `fonts` is omitted.
   * Defaults to 'public/fonts' resolved relative to `root`.
   */
  fontsDir?: string;
  /** Public URL prefix for auto-derived `src` descriptors (defaults to '/fonts') */
  publicBase?: string;
  /** Project root directory for resolving relative font paths (defaults to process.cwd()) */
  root?: string;
  /** Virtual CSS module ID to resolve (defaults to 'virtual:tipo-fonts.css') */
  virtualId?: string;
  /** Output CSS format: 'css' | 'tailwind' | 'panda' (defaults to 'css') */
  format?: OutputFormat;
  /** Default character frequency weighting preset (defaults to 'en-es') */
  charset?: CharsetPreset;
  /** Default system fallback profile when not specified per font */
  fallback?: FallbackFontName | FallbackFontProfile | (string & {});
  /** Include explanatory metric header comments in generated CSS (defaults to true) */
  includeComments?: boolean;
}

export interface TipoViteHmrContext {
  file: string;
  server: {
    moduleGraph: {
      getModuleById(id: string): unknown;
      invalidateModule(mod: unknown): void;
    };
    ws: {
      send(payload: { type: string; path?: string }): void;
    };
  };
}

export interface TipoVitePlugin {
  name: string;
  resolveId(id: string): string | undefined;
  load(id: string): string | undefined;
  handleHotUpdate(ctx: TipoViteHmrContext): unknown[] | void;
}

function normalizePublicUrl(base: string, filename: string): string {
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${cleanBase}/${filename}`;
}

function isSupportedFontFile(filePath: string): boolean {
  return SUPPORTED_FONT_EXTENSIONS.has(path.extname(filePath).toLowerCase());
}

/**
 * Zero-config Vite plugin that analyzes local self-hosted fonts (.woff2, .woff, .ttf, .otf)
 * at dev/build time and exposes a virtual CSS module (`virtual:tipo-fonts.css`) containing
 * exact zero-CLS `@font-face` + fallback override rules.
 */
export function tipoPlugin(options: TipoVitePluginOptions = {}): TipoVitePlugin {
  const virtualId = options.virtualId ?? 'virtual:tipo-fonts.css';
  const resolvedVirtualId = `\0${virtualId}`;
  const publicBase = options.publicBase ?? '/fonts';
  const defaultFormat: OutputFormat = options.format ?? 'css';
  const defaultCharset: CharsetPreset = options.charset ?? 'en-es';
  const includeComments = options.includeComments ?? true;

  const getRoot = (): string => path.resolve(options.root ?? process.cwd());

  const resolveEntries = (): Array<{ absPath: string; entry: TipoViteFontEntry }> => {
    const rootDir = getRoot();

    if (options.fonts && options.fonts.length > 0) {
      return options.fonts.map((raw) => {
        const entry: TipoViteFontEntry = typeof raw === 'string' ? { path: raw } : raw;
        const absPath = path.isAbsolute(entry.path)
          ? entry.path
          : path.resolve(rootDir, entry.path);
        return { absPath, entry };
      });
    }

    const scanDir = path.isAbsolute(options.fontsDir ?? 'public/fonts')
      ? (options.fontsDir ?? 'public/fonts')
      : path.resolve(rootDir, options.fontsDir ?? 'public/fonts');

    if (!fs.existsSync(scanDir)) {
      return [];
    }

    const files = fs
      .readdirSync(scanDir)
      .filter((file) => isSupportedFontFile(file))
      .sort((a, b) => a.localeCompare(b));

    return files.map((file) => {
      const absPath = path.join(scanDir, file);
      return { absPath, entry: { path: absPath } };
    });
  };

  let trackedFontPaths = new Set<string>();

  return {
    name: 'tipo:zero-cls-fonts',

    resolveId(id: string): string | undefined {
      if (id === virtualId || id === resolvedVirtualId) {
        return resolvedVirtualId;
      }
      return undefined;
    },

    load(id: string): string | undefined {
      if (id !== resolvedVirtualId && id !== virtualId) {
        return undefined;
      }

      const entries = resolveEntries();
      trackedFontPaths = new Set(entries.map((item) => item.absPath));

      if (entries.length === 0) {
        return includeComments
          ? '/* Tipo: no local font files configured or found in fontsDir */\n'
          : '';
      }

      const cssBlocks: string[] = [];

      for (const { absPath, entry } of entries) {
        if (!fs.existsSync(absPath)) {
          throw new TipoError('EMPTY_INPUT', `Tipo Vite plugin: font file not found: ${absPath}`);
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
          fontWeight: entry.fontWeight,
          fontStyle: entry.fontStyle,
          fontDisplay: entry.fontDisplay,
          genericFamily: entry.genericFamily,
          includeComments,
        });

        cssBlocks.push(output.css);
      }

      return `${cssBlocks.join('\n\n')}\n`;
    },

    handleHotUpdate(ctx: TipoViteHmrContext): unknown[] | void {
      const changed = path.resolve(ctx.file);
      const scanDir = path.resolve(getRoot(), options.fontsDir ?? 'public/fonts');
      const isWatchedExplicit = trackedFontPaths.has(changed);
      const isWatchedInDir =
        (!options.fonts || options.fonts.length === 0) &&
        isSupportedFontFile(changed) &&
        changed.startsWith(`${scanDir}${path.sep}`);

      if (!isWatchedExplicit && !isWatchedInDir) {
        return undefined;
      }

      const mod = ctx.server.moduleGraph.getModuleById(resolvedVirtualId);
      if (mod) {
        ctx.server.moduleGraph.invalidateModule(mod);
      }
      ctx.server.ws.send({ type: 'full-reload' });
      return [];
    },
  };
}

export default tipoPlugin;
