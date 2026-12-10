import { CharsetPreset, FallbackInput, FontFormat, FontStyle, GenericFontFamily, OutputFormat } from './index.js';
export declare const SUPPORTED_FONT_EXTENSIONS: ReadonlySet<string>;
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
export declare function normalizePublicUrl(base: string, filename: string): string;
export declare function isSupportedFontFile(filePath: string): boolean;
/**
 * Resolves explicit font entries or scans a directory for supported font binaries
 * (.woff2, .woff, .ttf, .otf) in deterministic lexicographical order.
 */
export declare function resolveTipoFontEntries(options: ResolveTipoFontEntriesOptions): ResolvedTipoFontScan;
/**
 * Reads, analyzes, and formats resolved local font entries into zero-CLS CSS.
 */
export declare function buildTipoStylesheet(entries: ReadonlyArray<ResolvedTipoFontEntry>, options?: BuildTipoStylesheetOptions): string;
