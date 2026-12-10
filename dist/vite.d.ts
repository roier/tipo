import { CharsetPreset, FallbackInput, OutputFormat } from './index.js';
import { TipoNodeFontEntry } from './node-entries.js';
export type TipoViteFontEntry = TipoNodeFontEntry;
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
    /** Default system fallback profile or cascade when not specified per font */
    fallback?: FallbackInput;
    /** Default CSS font-display descriptor (defaults to 'swap') */
    fontDisplay?: 'swap' | 'optional' | 'fallback' | 'block' | 'auto';
    /** Group multi-weight/style variants by font family using generateBatchFallbackCss (default: false) */
    groupByFamily?: boolean;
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
            send(payload: {
                type: string;
                path?: string;
            }): void;
        };
    };
}
export interface TipoVitePlugin {
    name: string;
    resolveId(id: string): string | undefined;
    load(id: string): string | undefined;
    handleHotUpdate(ctx: TipoViteHmrContext): unknown[] | void;
}
/**
 * Zero-config Vite plugin that analyzes local self-hosted fonts (.woff2, .woff, .ttf, .otf)
 * at dev/build time and exposes a virtual CSS module (`virtual:tipo-fonts.css`) containing
 * exact zero-CLS `@font-face` + fallback override rules.
 */
export declare function tipoPlugin(options?: TipoVitePluginOptions): TipoVitePlugin;
export default tipoPlugin;
